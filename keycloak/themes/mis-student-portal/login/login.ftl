<#import "passkeys.ftl" as passkeys>
<!doctype html>
<html lang="${lang}"<#if realm.internationalizationEnabled> dir="${(locale.rtl)?then('rtl','ltr')}"</#if>>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${msg("loginAccountTitle")}</title>
    <link rel="stylesheet" href="${url.resourcesPath}/css/login.css">
    <script src="${url.resourcesPath}/js/lordicon.js" defer></script>
    <script src="https://cdn.lordicon.com/lordicon.js" defer></script>
</head>
<body class="mis-login-page">
    <main class="login-shell">
        <section class="promo-panel" aria-label="MIS Executrain">
            <div class="promo-card">
                <div class="promo-icon" aria-hidden="true">
                    <lord-icon
                        id="promo-lord-icon"
                        src="${url.resourcesPath}/icons/handshake.json"
                        trigger="loop"
                        colors="secondary:#de1641"
                        style="width: 112px; height: 112px;"
                    ></lord-icon>
                </div>
                <div class="promo-copy">
                    <h1 id="promo-title">Your Partner In Tech Excellence</h1>
                    <p id="promo-desc">Elevate your workforce with industry-leading expertise, bridging the skills gap to prepare you for the future of technology.</p>
                </div>
                <div class="promo-pagination" role="group" aria-label="Promo variants">
                    <button type="button" class="is-active" data-promo-slide="0" aria-label="Slide 1: Your Partner In Tech Excellence" aria-pressed="true"></button>
                    <button type="button" data-promo-slide="1" aria-label="Slide 2: Empowering Next-Gen Leaders" aria-pressed="false"></button>
                    <button type="button" data-promo-slide="2" aria-label="Slide 3: World-Class Corporate Training" aria-pressed="false"></button>
                </div>
            </div>
        </section>

        <section class="form-panel" aria-labelledby="login-title">
            <div class="login-form-wrap">
                <img class="brand-logo" src="${url.resourcesPath}/img/ExecuTrain_logo.png" alt="ExecuTrain" width="160" height="40">
                <h2 id="login-title">Login To The System</h2>

                <#if message?has_content && !messagesPerField.existsError('username','password')>
                    <div class="login-message login-message-${message.type}" role="alert">${kcSanitize(message.summary)?no_esc}</div>
                </#if>

                <#if realm.password>
                    <form id="kc-form-login" action="${url.loginAction}" method="post" onsubmit="login.disabled = true; return true;">
                        <#if !usernameHidden??>
                            <div class="field-group">
                                <label for="username">Username or email</label>
                                <input id="username" name="username" type="text" value="${(login.username!'')}" autocomplete="username" autofocus dir="ltr" aria-invalid="<#if messagesPerField.existsError('username','password')>true</#if>" placeholder="Username or your@mail.com">
                                <#if messagesPerField.existsError('username','password')>
                                    <span class="field-error" role="alert">${kcSanitize(messagesPerField.getFirstError('username','password'))?no_esc}</span>
                                </#if>
                            </div>
                        </#if>

                        <div class="field-group">
                            <label for="password">${msg("password")}</label>
                            <div class="password-control">
                                <input id="password" name="password" type="password" autocomplete="current-password" aria-invalid="<#if messagesPerField.existsError('username','password')>true</#if>" placeholder="Your Password">
                                <button class="password-toggle" type="button" data-password-toggle data-label-show="${msg('showPassword')}" data-label-hide="${msg('hidePassword')}" aria-label="${msg('showPassword')}" aria-controls="password" aria-pressed="false">
                                    <lord-icon class="eye-icon" src="${url.resourcesPath}/icons/eye.json" trigger="click" colors="primary:#6b7280,secondary:#9ca3af" style="width:20px;height:20px;"></lord-icon>
                                </button>
                            </div>
                            <#if usernameHidden?? && messagesPerField.existsError('username','password')>
                                <span class="field-error" role="alert">${kcSanitize(messagesPerField.getFirstError('username','password'))?no_esc}</span>
                            </#if>
                        </div>

                        <#if realm.rememberMe && !usernameHidden??>
                            <label class="remember-control"><input id="rememberMe" name="rememberMe" type="checkbox" <#if login.rememberMe??>checked</#if>> <span>${msg("rememberMe")}</span></label>
                        </#if>

                        <div class="form-divider" aria-hidden="true"></div>
                        <input type="hidden" id="id-hidden-input" name="credentialId" <#if auth.selectedCredential?has_content>value="${auth.selectedCredential}"</#if>>
                        <button id="kc-login" name="login" type="submit"><span>${msg("doLogIn")}</span><lord-icon class="btn-icon" src="${url.resourcesPath}/icons/arrow-right.json" trigger="hover" target="button" colors="primary:#ffffff,secondary:#ffffff"></lord-icon></button>
                        <#if realm.resetPasswordAllowed>
                            <p class="forgot-password"><span>Forgot your password? </span><a href="${url.loginResetCredentialsUrl}">Click Here</a></p>
                        </#if>
                    </form>
                    <@passkeys.conditionalUIData />
                </#if>
            </div>
        </section>
    </main>
    <script src="${url.resourcesPath}/js/login.js?v=3" defer></script>
</body>
</html>
