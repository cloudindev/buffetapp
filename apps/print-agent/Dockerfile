# BuffetApp Print Agent — container image (Raspberry Pi / any Linux box).
#
# Build (context = this directory):
#   docker build -t buffetapp-print-agent apps/print-agent
#
# Pair once, then run. Use the HOST network: mDNS discovery needs multicast and
# the agent must reach printers on the restaurant LAN directly.
#   docker run --rm -it --network host -v buffetapp-agent:/data buffetapp-print-agent pair ABC123
#   docker run -d --name buffetapp-print-agent --restart unless-stopped \
#     --network host -v buffetapp-agent:/data buffetapp-print-agent
#
# docker-compose:
#   services:
#     print-agent:
#       image: buffetapp-print-agent
#       network_mode: host            # required (LAN printers + mDNS)
#       restart: unless-stopped
#       volumes: [ "buffetapp-agent:/data" ]
#       # USB printer: devices: [ "/dev/usb/lp0:/dev/usb/lp0" ] and group_add: [ "lp" ]
#   volumes: { buffetapp-agent: {} }

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund \
 && npm install --no-save --ignore-scripts --no-audit --no-fund typescript@5.9 @types/node@20
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npx tsc -p tsconfig.build.json \
 && npm prune --omit=dev --no-audit --no-fund

FROM node:22-alpine
ENV NODE_ENV=production \
    BUFFETAPP_AGENT_HOME=/data
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
RUN mkdir -p /data && chown node:node /data \
 && ln -s /app/dist/cli.js /usr/local/bin/buffetapp-print-agent \
 && chmod +x /app/dist/cli.js
USER node
VOLUME ["/data"]
ENTRYPOINT ["node", "/app/dist/cli.js"]
CMD ["run"]
