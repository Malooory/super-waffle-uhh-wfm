FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends curl unzip ca-certificates && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL -o /tmp/g.zip https://github.com/godotengine/godot/releases/download/3.5.3-stable/Godot_v3.5.3-stable_linux_headless.64.zip \
 && unzip -q /tmp/g.zip -d /tmp && mv /tmp/Godot_v3.5.3-stable_linux_headless.64 /usr/local/bin/godot && chmod +x /usr/local/bin/godot && rm /tmp/g.zip
COPY game.zip /tmp/game.zip
RUN mkdir /game && unzip -q /tmp/game.zip -d /game && rm /tmp/game.zip
CMD ["godot", "--path", "/game", "--no-window"]
