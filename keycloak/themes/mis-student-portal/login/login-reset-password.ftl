<!doctype html>
<html lang="${lang}"<#if realm.internationalizationEnabled> dir="${(locale.rtl)?then('rtl','ltr')}</#if>>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${msg("emailForgotTitle")}</title>
    <link rel="stylesheet" href="${url.resourcesPath}/css/login.css">
    <script src="${url.resourcesPath}/js/lordicon.js" defer></script>
    <script src="https://cdn.lordicon.com/lordicon.js" defer></script>
</head>
<body class="mis-login-page">
    <main class="login-shell forgot-password-shell">
        <section class="promo-panel forgot-promo-panel" aria-label="Password recovery">
            <div class="promo-card">
                <div class="promo-icon" aria-hidden="true">
                    <lord-icon
                        src="${url.resourcesPath}/icons/mail-key.json"
                        trigger="loop"
                        colors="primary:#de1641"
                        style="width: 112px; height: 112px;"
                    ></lord-icon>
                </div>
                <div class="promo-copy">
                    <h1>Forgot your password?</h1>
                    <p>Don't worry, it happens. Enter your email address and we'll send you a link to securely reset your password and get you back on track.</p>
                </div>
            </div>
        </section>

        <section class="form-panel" aria-labelledby="reset-title">
            <div class="login-form-wrap reset-form-wrap">
                <img class="brand-logo" src="${url.resourcesPath}/img/ExecuTrain_logo.png" alt="ExecuTrain" width="160" height="40">
                <div class="reset-heading">
                    <h2 id="reset-title">Forgot your password</h2>
                    <p>Please enter the email address you'd like your password reset information sent to</p>
                </div>

                <#if message?has_content && !messagesPerField.existsError('username')>
                    <div class="login-message login-message-${message.type}" role="alert">${kcSanitize(message.summary)?no_esc}</div>
                </#if>

                <form id="kc-reset-password-form" class="reset-form" action="${url.loginAction}" method="post">
                    <div class="field-group">
                        <label for="username"><#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if></label>
                        <input id="username" name="username" type="text" value="${(auth.attemptedUsername!'')}" autocomplete="username" autofocus dir="ltr" aria-invalid="<#if messagesPerField.existsError('username')>true</#if>" placeholder="<#if !realm.loginWithEmailAllowed>${msg('username')}<#elseif !realm.registrationEmailAsUsername>${msg('usernameOrEmail')}<#else>${msg('email')}</#if>">
                        <#if messagesPerField.existsError('username')>
                            <span class="field-error" role="alert">${kcSanitize(messagesPerField.getFirstError('username'))?no_esc}</span>
                        </#if>
                    </div>
                    <div class="form-divider" aria-hidden="true"></div>
                    <button id="kc-reset-submit" class="reset-submit" type="submit"><span>Request Reset Link</span><lord-icon class="btn-icon" src="${url.resourcesPath}/icons/arrow-right.json" trigger="hover" target="button" colors="primary:#ffffff,secondary:#ffffff"></lord-icon></button>
                    <a class="back-to-login" href="${url.loginUrl}">Back to Login</a>
                </form>
            </div>
        </section>
    </main>
    <script src="${url.resourcesPath}/js/login.js?v=5" defer></script>
</body>
</html>
