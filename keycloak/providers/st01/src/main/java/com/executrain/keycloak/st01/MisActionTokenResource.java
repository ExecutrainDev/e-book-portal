package com.executrain.keycloak.st01;

import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import org.keycloak.authentication.actiontoken.execactions.ExecuteActionsActionToken;
import org.keycloak.common.util.Time;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.ClientModel;
import org.keycloak.models.RealmModel;
import org.keycloak.models.UserModel;
import org.keycloak.services.resources.admin.fgap.AdminPermissionEvaluator;

import java.util.List;
import java.util.Map;
import java.net.URI;

@Produces(MediaType.APPLICATION_JSON)
public final class MisActionTokenResource {
    private final KeycloakSession session;
    private final RealmModel realm;
    private final AdminPermissionEvaluator permissions;

    public MisActionTokenResource(KeycloakSession session, RealmModel realm, AdminPermissionEvaluator permissions) {
        this.session = session;
        this.realm = realm;
        this.permissions = permissions;
    }

    @POST
    @Path("users/{userId}/execute-actions")
    @Consumes(MediaType.APPLICATION_JSON)
    public Response createExecuteActionsToken(@PathParam("userId") String userId, CreateTokenRequest request, @Context UriInfo uriInfo) {
        if (request == null || request.actions() == null || request.actions().isEmpty()
            || request.actions().size() > 5 || request.actions().stream().anyMatch(action -> !"UPDATE_PASSWORD".equals(action))
            || request.lifespanSeconds() < 60 || request.lifespanSeconds() > 604800
            || request.clientId() == null || request.clientId().isBlank()
            || request.redirectUri() == null || request.redirectUri().isBlank()) {
            return Response.status(Response.Status.BAD_REQUEST).entity(Map.of("error", "Invalid action token request")).build();
        }

        UserModel user = session.users().getUserById(realm, userId);
        if (user == null) return Response.status(Response.Status.NOT_FOUND).entity(Map.of("error", "User not found")).build();
        permissions.users().requireManage(user);

        if (user.getEmail() == null || user.getEmail().isBlank()) {
            return Response.status(Response.Status.BAD_REQUEST).entity(Map.of("error", "User email is required")).build();
        }
        ClientModel client = session.clients().getClientByClientId(realm, request.clientId());
        if (client == null || !isAllowedRedirectUri(client, request.redirectUri())) {
            return Response.status(Response.Status.BAD_REQUEST).entity(Map.of("error", "Unknown client")).build();
        }

        int expiration = Time.currentTime() + request.lifespanSeconds();
        ExecuteActionsActionToken token = new ExecuteActionsActionToken(
            user.getId(), user.getEmail(), expiration, request.actions(), request.redirectUri(), request.clientId()
        );
        String encoded = token.serialize(session, realm, uriInfo);
        user.setSingleAttribute(LatestExecuteActionsActionTokenHandler.LATEST_TOKEN_ATTRIBUTE, token.getId());
        return Response.ok(Map.of("token", encoded, "expiresAt", expiration)).build();
    }

    private boolean isAllowedRedirectUri(ClientModel client, String redirectUri) {
        try {
            URI parsed = URI.create(redirectUri);
            if (!("https".equalsIgnoreCase(parsed.getScheme()) || "http".equalsIgnoreCase(parsed.getScheme()))
                || parsed.getHost() == null || parsed.getUserInfo() != null) return false;
            return client.getRedirectUris().stream().anyMatch(allowed -> {
                if (allowed == null) return false;
                if (allowed.endsWith("*")) return redirectUri.startsWith(allowed.substring(0, allowed.length() - 1));
                return redirectUri.equals(allowed);
            });
        } catch (IllegalArgumentException error) {
            return false;
        }
    }

    public record CreateTokenRequest(List<String> actions, int lifespanSeconds, String clientId, String redirectUri) {
    }
}
