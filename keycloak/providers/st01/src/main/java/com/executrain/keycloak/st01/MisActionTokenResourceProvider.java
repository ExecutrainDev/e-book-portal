package com.executrain.keycloak.st01;

import org.keycloak.models.KeycloakSession;
import org.keycloak.models.RealmModel;
import org.keycloak.services.resources.admin.AdminEventBuilder;
import org.keycloak.services.resources.admin.ext.AdminRealmResourceProvider;
import org.keycloak.services.resources.admin.fgap.AdminPermissionEvaluator;

public final class MisActionTokenResourceProvider implements AdminRealmResourceProvider {
    private final KeycloakSession session;

    public MisActionTokenResourceProvider(KeycloakSession session) {
        this.session = session;
    }

    @Override
    public Object getResource(
        KeycloakSession session,
        RealmModel realm,
        AdminPermissionEvaluator permissions,
        AdminEventBuilder adminEvent
    ) {
        return new MisActionTokenResource(session, realm, permissions);
    }

    @Override
    public void close() {
    }
}
