module.exports = {
  apps: [
    {
      name: "adslivetv",
      script: "server.js",
      cwd: "/var/www/adslivetv",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "1G",
      kill_timeout: 5000,
      env: {
        NODE_ENV: "production",
        HOST: "0.0.0.0",
        PORT: 3000,
        SERVER_IP: "93.127.141.254",
      },
    },
  ],
};
