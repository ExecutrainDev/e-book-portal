<!doctype html>
<html lang="${lang}"<#if realm.internationalizationEnabled> dir="${(locale.rtl)?then('rtl','ltr')}</#if>>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${msg("updatePasswordTitle")}</title>
    <link rel="stylesheet" href="${url.resourcesPath}/css/login.css">
    <script src="${url.resourcesPath}/js/lordicon.js" defer></script>
    <script src="https://cdn.lordicon.com/lordicon.js" defer></script>
</head>
<body class="mis-login-page">
    <main class="login-shell update-password-shell">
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

        <section class="form-panel" aria-labelledby="update-password-title">
            <div class="login-form-wrap update-password-form-wrap">
                <img class="brand-logo" src="${url.resourcesPath}/img/ExecuTrain_logo.png" alt="ExecuTrain" width="160" height="40">
                <div class="update-password-heading">
                    <h2 id="update-password-title">${msg("updatePasswordTitle")}</h2>
                    <p>Enter and confirm your new password to continue.</p>
                </div>

                <#if message?has_content && !messagesPerField.existsError('password','password-confirm')>
                    <div class="login-message login-message-${message.type}" role="alert">${kcSanitize(message.summary)?no_esc}</div>
                </#if>

                <form id="kc-passwd-update-form" class="update-password-form" onsubmit="login.disabled = true; return true;" action="${url.loginAction}" method="post">
                    <div class="field-group">
                        <label for="password-new">${msg("passwordNew")}</label>
                        <div class="password-control">
                            <input id="password-new" name="password-new" type="password" autocomplete="new-password" autofocus aria-invalid="<#if messagesPerField.existsError('password','password-confirm')>true</#if>">
                            <button class="password-toggle" type="button" data-password-toggle aria-label="${msg('showPassword')}" aria-controls="password-new" data-label-show="${msg('showPassword')}" data-label-hide="${msg('hidePassword')}" aria-pressed="false">
                                <lord-icon class="eye-icon" src="${url.resourcesPath}/icons/eye.json" trigger="click" colors="primary:#6b7280,secondary:#9ca3af" style="width:20px;height:20px;"></lord-icon>
                            </button>
                        </div>
                        <#if messagesPerField.existsError('password')>
                            <span class="field-error" role="alert" aria-live="polite">${kcSanitize(messagesPerField.get('password'))?no_esc}</span>
                        </#if>
                    </div>

                    <div class="field-group">
                        <label for="password-confirm">${msg("passwordConfirm")}</label>
                        <div class="password-control">
                            <input id="password-confirm" name="password-confirm" type="password" autocomplete="new-password" aria-invalid="<#if messagesPerField.existsError('password-confirm')>true</#if>">
                            <button class="password-toggle" type="button" data-password-toggle aria-label="${msg('showPassword')}" aria-controls="password-confirm" data-label-show="${msg('showPassword')}" data-label-hide="${msg('hidePassword')}" aria-pressed="false">
                                <lord-icon class="eye-icon" src="${url.resourcesPath}/icons/eye.json" trigger="click" colors="primary:#6b7280,secondary:#9ca3af" style="width:20px;height:20px;"></lord-icon>
                            </button>
                        </div>
                        <#if messagesPerField.existsError('password-confirm')>
                            <span class="field-error" role="alert" aria-live="polite">${kcSanitize(messagesPerField.get('password-confirm'))?no_esc}</span>
                        </#if>
                    </div>

                    <label class="logout-sessions-control">
                        <input id="logout-sessions" name="logout-sessions" type="checkbox" value="on" checked>
                        <span>${msg("logoutOtherSessions")}</span>
                    </label>

                    <div class="form-divider" aria-hidden="true"></div>
                    <button id="kc-login" name="login" type="submit"><span>${msg("doSubmit")}</span><lord-icon class="btn-icon" src="${url.resourcesPath}/icons/arrow-right.json" trigger="hover" target="button" colors="primary:#ffffff,secondary:#ffffff"></lord-icon></button>
                    <#if isAppInitiatedAction??>
                        <button class="cancel-password-update" type="submit" name="cancel-aia" value="true">${msg("doCancel")}</button>
                    </#if>
                </form>
            </div>
        </section>
    </main>
    <script src="${url.resourcesPath}/js/login.js?v=4" defer></script>
</body>
</html>
