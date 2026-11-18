package com.executrain.keycloak.st01;

import org.keycloak.Config;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.KeycloakSessionFactory;
import org.keycloak.services.resources.admin.ext.AdminRealmResourceProvider;
import org.keycloak.services.resources.admin.ext.AdminRealmResourceProviderFactory;


public final class MisActionTokenResourceProviderFactory implements AdminRealmResourceProviderFactory {
    public static final String ID = "mis-action-tokens";

    @Override
    public AdminRealmResourceProvider create(KeycloakSession session) {
        return new MisActionTokenResourceProvider(session);
    }

    @Override
    public void init(Config.Scope config) {
    }

    @Override
    public String getId() {
        return ID;
    }

    @Override
    public void postInit(KeycloakSessionFactory factory) {
    }

    @Override
    public void close() {
    }
}
