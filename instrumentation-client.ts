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
    // Solicitação de vínculo ao condomínio (previne flood de pendências para o síndico)
    {
      path: "/api/memberships/request",
      method: "POST",
    },
    // Geração de link de WhatsApp mascarado (previne scraping de contatos)
    {
      path: "/api/contacts/whatsapp-link",
      method: "POST",
    },
    // Criação de reservas e anúncios (previne bloqueio automatizado de itens/vagas)
    {
      path: "/api/reservations",
      method: "POST",
    },
    {
      path: "/api/classifieds",
      method: "POST",
    },
    {
      path: "/api/garage-listings",
      method: "POST",
    },
    {
      path: "/api/services",
      method: "POST",
    },
    // Geração de URL pré-assinada de upload para R2 (previne abuso de armazenamento)
    {
      path: "/api/uploads/presign",
      method: "POST",
    },
  ],
});
