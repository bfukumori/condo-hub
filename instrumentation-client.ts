import { initBotId } from "botid/client/core";

initBotId({
  protect: [
    // Autenticação e criação de conta (previne brute-force e bots de cadastro)
    {
      path: "/api/auth/login",
      method: "POST",
    },
    {
      path: "/api/auth/register",
      method: "POST",
    },
  ],
});
