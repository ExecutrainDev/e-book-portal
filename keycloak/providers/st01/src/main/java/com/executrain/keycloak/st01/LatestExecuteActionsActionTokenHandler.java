package com.executrain.keycloak.st01;

import java.util.Arrays;
import java.util.Objects;

import org.keycloak.TokenVerifier.Predicate;
import org.keycloak.authentication.actiontoken.ActionTokenContext;
import org.keycloak.authentication.actiontoken.TokenUtils;
import org.keycloak.authentication.actiontoken.execactions.ExecuteActionsActionToken;
import org.keycloak.authentication.actiontoken.execactions.ExecuteActionsActionTokenHandler;
import org.keycloak.events.Errors;
import org.keycloak.models.UserModel;

/** Rejects activation links superseded by a newer link for the same account. */
public final class LatestExecuteActionsActionTokenHandler extends ExecuteActionsActionTokenHandler {
    public static final String LATEST_TOKEN_ATTRIBUTE = "mis_latest_activation_token_id";

    @Override
    public int order() {
        return 100;
    }

    @Override
    public Predicate<? super ExecuteActionsActionToken>[] getVerifiers(
        ActionTokenContext<ExecuteActionsActionToken> context
    ) {
        Predicate<? super ExecuteActionsActionToken>[] inherited = super.getVerifiers(context);
        Predicate<ExecuteActionsActionToken> latestToken = TokenUtils.checkThat(token -> {
            UserModel user = context.getAuthenticationSession().getAuthenticatedUser();
            if (user == null) return false;
            String latestTokenId = user.getFirstAttribute(LATEST_TOKEN_ATTRIBUTE);
            // Keep links issued before this provider was deployed usable until a resend records a latest ID.
            return latestTokenId == null || Objects.equals(token.getId(), latestTokenId);
        }, Errors.NOT_ALLOWED, "invalidActivationLink");

        @SuppressWarnings("unchecked")
        Predicate<? super ExecuteActionsActionToken>[] combined = Arrays.copyOf(inherited, inherited.length + 1);
        combined[inherited.length] = latestToken;
        return combined;
    }
}
