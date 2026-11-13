param([switch]$Apply)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$rootEnvPath = Join-Path $repositoryRoot '.env'
$profilePath = Join-Path $repositoryRoot 'keycloak\user-profile\mis-student-portal.json'

if (!(Test-Path -LiteralPath $rootEnvPath)) {
    throw 'The root .env file is missing; copy .env.example and configure local Keycloak credentials first.'
}
if (!(Test-Path -LiteralPath $profilePath)) {
    throw 'The MIS user profile definition is missing.'
}

$envValues = @{}
foreach ($line in Get-Content -LiteralPath $rootEnvPath) {
    if ($line -match '^\s*([A-Z0-9_]+)=(.*)$') {
        $value = $Matches[2].Trim()
        if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
            $value = $value.Substring(1, $value.Length - 2)
        }
        $envValues[$Matches[1]] = $value
    }
}

foreach ($key in @('KEYCLOAK_PORT', 'KEYCLOAK_BOOTSTRAP_ADMIN_USERNAME', 'KEYCLOAK_BOOTSTRAP_ADMIN_PASSWORD')) {
    if ([string]::IsNullOrWhiteSpace($envValues[$key])) { throw "Missing $key in root .env." }
}

$baseUrl = "http://localhost:$($envValues['KEYCLOAK_PORT'])"
$realmUrl = "$baseUrl/admin/realms/mis-student-portal"
$profileUrl = "$realmUrl/users/profile"
$profileDefinition = Get-Content -LiteralPath $profilePath -Raw | ConvertFrom-Json
$sourceDefinition = $profileDefinition.attributes | Where-Object { $_.name -eq 'mis_account_source' } | Select-Object -First 1
if (!$sourceDefinition) { throw 'mis_account_source is missing from the MIS user profile definition.' }

try {
    $tokenReply = Invoke-RestMethod -Method Post `
        -Uri "$baseUrl/realms/master/protocol/openid-connect/token" `
        -ContentType 'application/x-www-form-urlencoded' `
        -Body @{
            grant_type = 'password'
            client_id = 'admin-cli'
            username = $envValues['KEYCLOAK_BOOTSTRAP_ADMIN_USERNAME']
            password = $envValues['KEYCLOAK_BOOTSTRAP_ADMIN_PASSWORD']
        }
    $headers = @{ Authorization = "Bearer $($tokenReply.access_token)" }
    $profile = Invoke-RestMethod -Method Get -Uri $profileUrl -Headers $headers
} catch {
    throw 'Could not read the MIS User Profile from local Keycloak. Check that Keycloak is running and the bootstrap admin credentials in .env are valid.'
}

$existingAttributes = @($profile.attributes)
$otherAttributes = @($existingAttributes | Where-Object { $_.name -ne 'mis_account_source' })
$profile.attributes = @($otherAttributes) + @($sourceDefinition)

if (!$Apply) {
    Write-Output 'Ready to register the admin-only mis_account_source attribute in the local MIS realm. No Keycloak settings were changed. Re-run with -Apply to apply.'
    exit 0
}

try {
    $body = $profile | ConvertTo-Json -Depth 100 -Compress
    Invoke-RestMethod -Method Put -Uri $profileUrl -Headers $headers -ContentType 'application/json' -Body $body | Out-Null
    $verified = Invoke-RestMethod -Method Get -Uri $profileUrl -Headers $headers
    $verifiedSource = @($verified.attributes | Where-Object { $_.name -eq 'mis_account_source' })
    if ($verifiedSource.Count -ne 1) { throw 'Keycloak did not retain the mis_account_source attribute definition.' }
    Write-Output 'Configured and verified the admin-only mis_account_source attribute in the local MIS realm.'
} catch {
    throw "Could not configure the MIS User Profile: $($_.Exception.Message)"
}
