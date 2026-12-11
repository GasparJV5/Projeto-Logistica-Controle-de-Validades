# Integração SharePoint + Power Platform

Documento de referência arquitetural para conectar o controle de validade a listas do SharePoint e automações via Power Platform, contemplando operação corporativa, acesso externo e fallback offline.

---

## Plano A — Ambiente Corporativo (Ideal)

### Condições
- Usuário autenticado na rede da empresa
- Acesso ao SharePoint permitido
- Permissões na lista configuradas

### Funcionamento
- Utiliza autenticação padrão da sessão do navegador
- Requisições `fetch` autenticadas diretamente na API REST do SharePoint

### Exemplo
```js
fetch(`${siteUrl}/_api/web/lists/GetByTitle('Lista')/items`, {
  headers: { Accept: "application/json;odata=verbose" },
  credentials: "include",
});
```

### Resultado esperado
- Funcionamento completo
- Sem bloqueio de CORS no domínio corporativo

---

## Plano B — Ambiente Externo Autenticado

### Condições
- Usuário fora da rede corporativa
- Sessão do Microsoft 365 / Office ativa no navegador

### Possíveis problemas
- Token expirado ou expirando durante o uso
- Bloqueio parcial de cookies/CORS conforme política de tenant

### Solução
- Garantir login prévio no SharePoint antes de abrir a aplicação
- Recarregar a sessão quando houver erro `401`/`403`

### Resultado esperado
- Funcional com renovação periódica de sessão

---

## Plano C — Ambiente Isolado (Fallback / Demonstração)

### Condições
- Sem acesso ao SharePoint (ambiente local, offline ou portfólio)

### Solução
- Persistência em `localStorage` com exportação/importação JSON e CSV
- Carga de dados fictícios de demonstração para testes sem dependência externa

### Exemplo de payload
```json
[
  {
    "produto": "Produto Exemplo",
    "lote": "LT-2026-01",
    "fabricacao": "2026-01-10",
    "validade": "2026-12-31"
  }
]
```

### Resultado esperado
- Interface 100% operacional para demonstração e testes locais sem expor dados reais

---

## Considerações de Segurança

- Não versionar tokens, senhas ou URLs internas com identificadores confidenciais no repositório.
- Evitar hardcode de credenciais no código front-end.
- Em cenários com integração externa futura (Node.js / FastAPI / n8n / Power Automate), manter segredos exclusivamente no servidor via variáveis de ambiente.
