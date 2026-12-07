param([switch]$Apply)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

function Read-DotEnv([string]$filePath) {
    $values = @{}
    foreach ($lineText in Get-Content -LiteralPath $filePath) {
        if ($lineText -match '^\s*([A-Z0-9_]+)=(.*)$') {
            $value = $Matches[2].Trim()
            if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
                $value = $value.Substring(1, $value.Length - 2)
            }
            $values[$Matches[1]] = $value
        }
    }
    return $values
}

$rootEnvPath = Join-Path $repositoryRoot '.env'
$keycloakEnvPath = Join-Path $repositoryRoot 'keycloak\.env'
if (!(Test-Path -LiteralPath $rootEnvPath)) {
    throw 'The root .env file is missing; copy .env.example and configure local credentials first.'
}

$rootEnv = Read-DotEnv $rootEnvPath
$mailEnv = if (Test-Path -LiteralPath $keycloakEnvPath) { Read-DotEnv $keycloakEnvPath } else { @{} }
$requiredRoot = @('KEYCLOAK_PORT', 'KEYCLOAK_BOOTSTRAP_ADMIN_USERNAME', 'KEYCLOAK_BOOTSTRAP_ADMIN_PASSWORD', 'KEYCLOAK_ROLE_READER_CLIENT_SECRET')
foreach ($key in $requiredRoot) { if ([string]::IsNullOrWhiteSpace($rootEnv[$key])) { throw "Missing $key in root .env." } }
if ($rootEnv['KEYCLOAK_ROLE_READER_CLIENT_SECRET'] -eq 'CHANGE_ME') { throw 'Set KEYCLOAK_ROLE_READER_CLIENT_SECRET in root .env before configuring Keycloak.' }
$requiredMail = @('MAIL_HOST', 'MAIL_PORT', 'MAIL_USERNAME', 'MAIL_PASSWORD', 'MAIL_FROM_ADDRESS')
$configureSmtp = @($requiredMail | Where-Object { [string]::IsNullOrWhiteSpace($mailEnv[$_]) }).Count -eq 0
$mailEncryption = if ([string]::IsNullOrWhiteSpace($mailEnv['MAIL_ENCRYPTION'])) { 'tls' } else { $mailEnv['MAIL_ENCRYPTION'].ToLowerInvariant() }
if ($configureSmtp -and $mailEncryption -notin @('tls', 'ssl', 'none')) {
    throw 'MAIL_ENCRYPTION in keycloak/.env must be tls, ssl, or none.'
}

$baseUrl = "http://localhost:$($rootEnv['KEYCLOAK_PORT'])"
$realmUrl = "$baseUrl/admin/realms/mis-student-portal"
$frontendClientId = 'mis-student-portal-frontend'
$studentFrontendClientId = 'student-portal-frontend'
$roleReaderClientId = 'mis-role-reader'
$accountProvisionerClientId = 'mis-account-provisioner'
$realmDefinitionPath = Join-Path $repositoryRoot 'keycloak\realm\mis-student-portal.json'
$realmDefinition = Get-Content -LiteralPath $realmDefinitionPath -Raw | ConvertFrom-Json
$provisionerDefinition = $realmDefinition.clients | Where-Object { $_.clientId -eq $accountProvisionerClientId } | Select-Object -First 1
if (!$provisionerDefinition -or [string]::IsNullOrWhiteSpace($provisionerDefinition.secret)) {
    throw 'The mis-account-provisioner client or its secret is missing from keycloak/realm/mis-student-portal.json.'
}

try {
    $tokenReply = Invoke-RestMethod -Method Post `
        -Uri "$baseUrl/realms/master/protocol/openid-connect/token" `
        -ContentType 'application/x-www-form-urlencoded' `
        -Body @{
            grant_type = 'password'
            client_id = 'admin-cli'
            username = $rootEnv['KEYCLOAK_BOOTSTRAP_ADMIN_USERNAME']
            password = $rootEnv['KEYCLOAK_BOOTSTRAP_ADMIN_PASSWORD']
        }
    $headers = @{ Authorization = "Bearer $($tokenReply.access_token)" }
    $realm = Invoke-RestMethod -Method Get -Uri $realmUrl -Headers $headers
    $clientMatches = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients?clientId=$frontendClientId" -Headers $headers
    if (!$clientMatches -or $clientMatches.Count -ne 1) {
        throw 'The MIS frontend OIDC client could not be resolved in the MIS realm.'
    }
    $frontendClient = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients/$($clientMatches[0].id)" -Headers $headers
    $studentClientMatches = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients?clientId=$studentFrontendClientId" -Headers $headers
    if ($studentClientMatches -and $studentClientMatches.Count -gt 1) {
        throw 'More than one Student Portal client was found in the MIS realm.'
    }
    $roleReaderClientMatches = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients?clientId=$roleReaderClientId" -Headers $headers
    if ($roleReaderClientMatches -and $roleReaderClientMatches.Count -gt 1) {
        throw 'More than one MIS role-reader client was found in the MIS realm.'
    }
    $provisionerClientMatches = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients?clientId=$accountProvisionerClientId" -Headers $headers
    if (!$provisionerClientMatches -or $provisionerClientMatches.Count -ne 1) {
        throw 'The MIS account-provisioner client could not be resolved in the MIS realm.'
    }
} catch {
    throw 'Could not read the MIS realm or frontend client from the local Keycloak Admin API. Check that Keycloak is running and the bootstrap admin credentials in .env are valid.'
}

$frontendClient.publicClient = $true
$frontendClient.standardFlowEnabled = $true
$frontendClient.redirectUris = @($frontendClient.redirectUris + @('https://mis.executrain.co.id/', 'http://localhost:3100/dashboard', 'http://localhost:3100/*', 'http://localhost:3000/dashboard', 'http://localhost:3000/*') | Select-Object -Unique)
$frontendClient.webOrigins = @($frontendClient.webOrigins + @('http://localhost:3100', 'http://localhost:3000') | Select-Object -Unique)
$clientAttributes = $frontendClient.attributes
if ($null -eq $clientAttributes) {
    $clientAttributes = [pscustomobject]@{}
    $frontendClient | Add-Member -NotePropertyName attributes -NotePropertyValue $clientAttributes -Force
}
$clientAttributes | Add-Member -NotePropertyName 'pkce.code.challenge.method' -NotePropertyValue 'S256' -Force

$attributes = $realm.attributes
if ($null -eq $attributes) {
    $attributes = [pscustomobject]@{}
    $realm | Add-Member -NotePropertyName attributes -NotePropertyValue $attributes -Force
}
$attributes | Add-Member -NotePropertyName 'actionTokenGeneratedByUserLifespan.reset-credentials' -NotePropertyValue '900' -Force

$realm.loginWithEmailAllowed = $true
$realm.registrationEmailAsUsername = $false
$realm.resetPasswordAllowed = $true
$realm.internationalizationEnabled = $true
$realm | Add-Member -NotePropertyName 'supportedLocales' -NotePropertyValue @('en') -Force
$realm | Add-Member -NotePropertyName 'defaultLocale' -NotePropertyValue 'en' -Force
$realm.bruteForceProtected = $true
$realm.permanentLockout = $false
$realm.failureFactor = 10
$realm.bruteForceStrategy = 'MULTIPLE'
$realm.waitIncrementSeconds = 300
$realm.maxFailureWaitSeconds = 300
if ($configureSmtp) {
    $mailSsl = if ($mailEncryption -eq 'ssl') { 'true' } else { 'false' }
    $mailStartTls = if ($mailEncryption -eq 'tls') { 'true' } else { 'false' }
    $realm.smtpServer = [pscustomobject]@{
        host = $mailEnv['MAIL_HOST']
        port = $mailEnv['MAIL_PORT']
        from = $mailEnv['MAIL_FROM_ADDRESS']
        fromDisplayName = 'MIS Student Portal'
        auth = 'true'
        user = $mailEnv['MAIL_USERNAME']
        password = $mailEnv['MAIL_PASSWORD']
        ssl = $mailSsl
        starttls = $mailStartTls
    }
}

if (!$Apply) {
    Write-Output 'Ready to configure ST-01, MIS browser clients (public clients with PKCE S256), and the confidential MIS role-reader service client. No settings were changed. Re-run with -Apply to apply.'
    exit 0
}

$configurationStep = 'saving realm settings'
try {
    $body = $realm | ConvertTo-Json -Depth 100 -Compress
    Invoke-RestMethod -Method Put -Uri $realmUrl -Headers $headers -ContentType 'application/json' -Body $body | Out-Null
    $configurationStep = 'updating the MIS frontend client'
    $clientBody = $frontendClient | ConvertTo-Json -Depth 100 -Compress
    Invoke-RestMethod -Method Put -Uri "$realmUrl/clients/$($clientMatches[0].id)" -Headers $headers -ContentType 'application/json' -Body $clientBody | Out-Null

    if (!$studentClientMatches) {
        $studentClientDefinition = [pscustomobject]@{
            clientId = $studentFrontendClientId
            name = 'Student Portal Frontend'
            enabled = $true
            protocol = 'openid-connect'
            publicClient = $true
            standardFlowEnabled = $true
            directAccessGrantsEnabled = $false
            implicitFlowEnabled = $false
            fullScopeAllowed = $true
            attributes = @{ 'pkce.code.challenge.method' = 'S256' }
            redirectUris = @('http://localhost:3001/dashboard', 'http://localhost:3001/*')
            webOrigins = @('http://localhost:3001')
            protocolMappers = @(@{
                name = 'student-portal-audience'
                protocol = 'openid-connect'
                protocolMapper = 'oidc-audience-mapper'
                consentRequired = $false
                config = @{
                    'included.client.audience' = $studentFrontendClientId
                    'access.token.claim' = 'true'
                    'id.token.claim' = 'false'
                }
            })
        }
        $studentClientBody = $studentClientDefinition | ConvertTo-Json -Depth 100 -Compress
        Invoke-RestMethod -Method Post -Uri "$realmUrl/clients" -Headers $headers -ContentType 'application/json' -Body $studentClientBody | Out-Null
        $studentClientMatches = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients?clientId=$studentFrontendClientId" -Headers $headers
    }

    if (!$studentClientMatches -or $studentClientMatches.Count -ne 1) {
        throw 'Could not create or resolve the Student Portal OIDC client.'
    }
    $configurationStep = 'updating the Student Portal client'
    $studentClient = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients/$($studentClientMatches[0].id)" -Headers $headers
    $studentClient.publicClient = $true
    $studentClient.standardFlowEnabled = $true
    $studentClient.directAccessGrantsEnabled = $false
    $studentClient.fullScopeAllowed = $true
    $studentClient.redirectUris = @($studentClient.redirectUris + @('http://localhost:3001/dashboard', 'http://localhost:3001/*') | Select-Object -Unique)
    $studentClient.webOrigins = @($studentClient.webOrigins + 'http://localhost:3001' | Select-Object -Unique)
    if ($null -eq $studentClient.attributes) { $studentClient | Add-Member -NotePropertyName attributes -NotePropertyValue ([pscustomobject]@{}) -Force }
    $studentClient.attributes | Add-Member -NotePropertyName 'pkce.code.challenge.method' -NotePropertyValue 'S256' -Force
    $studentAudienceMapper = @{
        name = 'student-portal-audience'
        protocol = 'openid-connect'
        protocolMapper = 'oidc-audience-mapper'
        consentRequired = $false
        config = @{
            'included.client.audience' = $studentFrontendClientId
            'access.token.claim' = 'true'
            'id.token.claim' = 'false'
        }
    }
    $studentClient.protocolMappers = @($studentClient.protocolMappers | Where-Object { $_.name -ne 'student-portal-audience' }) + @($studentAudienceMapper)
    $studentClientBody = $studentClient | ConvertTo-Json -Depth 100 -Compress
    Invoke-RestMethod -Method Put -Uri "$realmUrl/clients/$($studentClientMatches[0].id)" -Headers $headers -ContentType 'application/json' -Body $studentClientBody | Out-Null

    $configurationStep = 'creating the MIS role-reader client'
    if (!$roleReaderClientMatches) {
        $roleReaderClientDefinition = [pscustomobject]@{
            clientId = $roleReaderClientId
            name = 'MIS Role Reader Service'
            enabled = $true
            protocol = 'openid-connect'
            publicClient = $false
            clientAuthenticatorType = 'client-secret'
            secret = $rootEnv['KEYCLOAK_ROLE_READER_CLIENT_SECRET']
            serviceAccountsEnabled = $true
            standardFlowEnabled = $false
            directAccessGrantsEnabled = $false
            implicitFlowEnabled = $false
            fullScopeAllowed = $true
            protocolMappers = @()
        }
        $roleReaderClientBody = $roleReaderClientDefinition | ConvertTo-Json -Depth 100 -Compress
        Invoke-RestMethod -Method Post -Uri "$realmUrl/clients" -Headers $headers -ContentType 'application/json' -Body $roleReaderClientBody | Out-Null
        $roleReaderClientMatches = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients?clientId=$roleReaderClientId" -Headers $headers
    }

    if (!$roleReaderClientMatches -or $roleReaderClientMatches.Count -ne 1) {
        throw 'Could not create or resolve the MIS role-reader client.'
    }
    $configurationStep = 'configuring the MIS role-reader client'
    $roleReaderClient = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients/$($roleReaderClientMatches[0].id)" -Headers $headers
    $roleReaderClient.enabled = $true
    $roleReaderClient.publicClient = $false
    $roleReaderClient.clientAuthenticatorType = 'client-secret'
    $roleReaderClient.serviceAccountsEnabled = $true
    $roleReaderClient.standardFlowEnabled = $false
    $roleReaderClient.directAccessGrantsEnabled = $false
    $roleReaderClient.implicitFlowEnabled = $false
    $roleReaderClient.fullScopeAllowed = $true
    $roleReaderClientBody = $roleReaderClient | ConvertTo-Json -Depth 100 -Compress
    Invoke-RestMethod -Method Put -Uri "$realmUrl/clients/$($roleReaderClientMatches[0].id)" -Headers $headers -ContentType 'application/json' -Body $roleReaderClientBody | Out-Null

    $configurationStep = 'checking the MIS role-reader secret'
    $roleReaderCredential = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients/$($roleReaderClientMatches[0].id)/client-secret" -Headers $headers
    if ($roleReaderCredential.value -ne $rootEnv['KEYCLOAK_ROLE_READER_CLIENT_SECRET']) {
        throw 'The mis-role-reader client secret in Keycloak does not match KEYCLOAK_ROLE_READER_CLIENT_SECRET in the root .env.'
    }

    $configurationStep = 'assigning the role-reader permission'
    $configurationStep = 'resolving the role-reader service account'
    $serviceAccount = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients/$($roleReaderClientMatches[0].id)/service-account-user" -Headers $headers
    $configurationStep = 'resolving realm-management'
    $realmManagementMatches = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients?clientId=realm-management" -Headers $headers
    if (!$realmManagementMatches -or $realmManagementMatches.Count -ne 1) {
        throw 'Could not resolve the realm-management client.'
    }
    $configurationStep = 'resolving realm-management view-users'
    $viewUsersRole = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients/$($realmManagementMatches[0].id)/roles/view-users" -Headers $headers
    $configurationStep = 'checking existing role-reader permissions'
    $assignedRoles = Invoke-RestMethod -Method Get -Uri "$realmUrl/users/$($serviceAccount.id)/role-mappings/clients/$($realmManagementMatches[0].id)" -Headers $headers
    if (!($assignedRoles | Where-Object { $_.id -eq $viewUsersRole.id })) {
        $configurationStep = 'granting realm-management view-users to the role-reader service account'
        $roleBody = ConvertTo-Json -InputObject @($viewUsersRole) -Depth 20 -Compress
        Invoke-RestMethod -Method Post -Uri "$realmUrl/users/$($serviceAccount.id)/role-mappings/clients/$($realmManagementMatches[0].id)" -Headers $headers -ContentType 'application/json' -Body $roleBody | Out-Null
    }

    $configurationStep = 'updating the MIS account-provisioner client'
    $provisionerClient = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients/$($provisionerClientMatches[0].id)" -Headers $headers
    $provisionerClient.enabled = $true
    $provisionerClient.publicClient = $false
    $provisionerClient.clientAuthenticatorType = 'client-secret'
    $provisionerClient.secret = $provisionerDefinition.secret
    $provisionerClient.serviceAccountsEnabled = $true
    $provisionerClient.standardFlowEnabled = $false
    $provisionerClient.directAccessGrantsEnabled = $false
    $provisionerClient.implicitFlowEnabled = $false
    $provisionerClientBody = $provisionerClient | ConvertTo-Json -Depth 100 -Compress
    Invoke-RestMethod -Method Put -Uri "$realmUrl/clients/$($provisionerClientMatches[0].id)" -Headers $headers -ContentType 'application/json' -Body $provisionerClientBody | Out-Null

    $configurationStep = 'synchronizing the internal API provisioner secret'
    $internalApiEnvPath = Join-Path $repositoryRoot 'app\be\internal-api\.env'
    if (!(Test-Path -LiteralPath $internalApiEnvPath)) {
        throw 'app/be/internal-api/.env is missing; copy its example before configuring the local API.'
    }
    $internalApiEnvText = [System.IO.File]::ReadAllText($internalApiEnvPath)
    if ($internalApiEnvText -match '(?m)^KEYCLOAK_PROVISIONER_CLIENT_SECRET=') {
        $internalApiEnvText = [regex]::Replace($internalApiEnvText, '(?m)^KEYCLOAK_PROVISIONER_CLIENT_SECRET=.*$', ('KEYCLOAK_PROVISIONER_CLIENT_SECRET=' + $provisionerDefinition.secret))
    } else {
        $internalApiEnvText = $internalApiEnvText.TrimEnd("`r", "`n") + "`r`nKEYCLOAK_PROVISIONER_CLIENT_SECRET=$($provisionerDefinition.secret)`r`n"
    }
    [System.IO.File]::WriteAllText($internalApiEnvPath, $internalApiEnvText, [System.Text.UTF8Encoding]::new($false))

    $configurationStep = 'resolving the MIS account-provisioner service account'
    $provisionerServiceAccount = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients/$($provisionerClientMatches[0].id)/service-account-user" -Headers $headers
    $configurationStep = 'granting MIS account-provisioner permissions'
    foreach ($roleName in @('query-users', 'view-users', 'manage-users')) {
        $provisionerRole = Invoke-RestMethod -Method Get -Uri "$realmUrl/clients/$($realmManagementMatches[0].id)/roles/$roleName" -Headers $headers
        $provisionerRoles = Invoke-RestMethod -Method Get -Uri "$realmUrl/users/$($provisionerServiceAccount.id)/role-mappings/clients/$($realmManagementMatches[0].id)" -Headers $headers
        if (!($provisionerRoles | Where-Object { $_.id -eq $provisionerRole.id })) {
            $provisionerRoleBody = ConvertTo-Json -InputObject @($provisionerRole) -Depth 20 -Compress
            Invoke-RestMethod -Method Post -Uri "$realmUrl/users/$($provisionerServiceAccount.id)/role-mappings/clients/$($realmManagementMatches[0].id)" -Headers $headers -ContentType 'application/json' -Body $provisionerRoleBody | Out-Null
        }
    }
} catch {
    throw "Keycloak configuration failed while $configurationStep. No credentials or server response details were printed."
}

if ($configureSmtp) {
    Write-Output 'Local Keycloak configuration saved. Browser clients use PKCE S256 and include local redirect addresses. The MIS role-reader and account-provisioner clients and their realm-management permissions are configured. Reset link lifetime: 15 minutes; login accepts username or email; accounts lock for 5 minutes after 10 consecutive failures. SMTP configured from keycloak/.env.'
} else {
    Write-Output 'Local Keycloak configuration saved. Browser clients use PKCE S256 and include local redirect addresses. The MIS role-reader and account-provisioner clients and their realm-management permissions are configured. SMTP settings were left unchanged because keycloak/.env does not contain all MAIL_* values.'
}
