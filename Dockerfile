FROM caddy:2.11.9-alpine AS caddy

# The copy loses the cap_net_bind_service file capability, which stops the binary from starting in a pod that drops all capabilities.
RUN cp /usr/bin/caddy /caddy

FROM scratch

COPY --from=caddy /caddy /caddy
COPY Caddyfile /etc/caddy/Caddyfile
COPY public/ /www/

USER 2000:2000

EXPOSE 1080
ENTRYPOINT ["/caddy", "run", "--config", "/etc/caddy/Caddyfile"]
