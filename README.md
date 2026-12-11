# ValidaLOG — Controle de Validade e Lotes

Aplicação web front-end para acompanhamento preventivo da vida útil de materiais e lotes em estoque logístico, auxiliando na priorização **FEFO** (*First Expired, First Out*), geração de **Carta de Troca** e redução de perdas operacionais.

---

## Regra de Negócio

Cada item é classificado automaticamente a partir das datas de **fabricação** e **validade** em relação à data atual:

- **Em dia:** mais de 30% da vida útil restante
- **Crítico:** 30% ou menos da vida útil restante *(sinaliza necessidade de priorização ou solicitação de Carta de Troca)*
- **Vencido:** data atual igual ou superior à data de validade

---

## Funcionalidades Implementadas

- **Dashboard de indicadores:** totais ativos de itens *Em dia*, *Crítico* e *Vencido*.
- **Quadro Kanban ordenado por vencimento:** exibição automática em três colunas com barra de percentual consumido e data limite crítica.
- **Cadastro completo e edição:** NF (opcional), Produto, Lote (opcional), Quantidade (opcional), Fabricação, Validade e Observação, com validação de datas e alerta de duplicidade.
- **Gerador de Carta de Troca:** criação instantânea do documento para itens críticos ou vencidos, com cópia para área de transferência e impressão dedicada.
- **Busca, filtros e gestão de inativos:** pesquisa por texto, filtro por status e visualização/reativação/exclusão de itens inativos.
- **Exportação e backup:** exportação em **CSV** (compatível com Excel PT-BR), backup/restauração em **JSON** com validação e impressão de relatório gerencial.
- **Modo Demonstração:** botão **Carregar dados demo** para testar todos os estados imediatamente com lotes fictícios.

---

## Tecnologias

- HTML5 semântico
- CSS3 responsivo (Grid, Flexbox e `@media print`)
- JavaScript (Vanilla ES6+) com persistência local em `localStorage`

---

## Estrutura do Projeto

```text
Projeto-Logistica-Controle-de-Validades/
├── index.html                  # Interface principal (pronta para GitHub Pages)
├── css/
│   └── style.css               # Estilos responsivos e layout de impressão
├── js/
│   └── app.js                  # Regras de cálculo, Kanban, CSV/JSON e Carta de Troca
├── doc/
│   └── integracao-sharepoint.md # Arquitetura de integração SharePoint / fallback offline
└── README.md
```

---

## Como Executar Localmente

Como é uma aplicação 100% estática (zero dependências de build), você pode abrir de duas formas:

1. **Direto no navegador:** dê um duplo clique em `index.html`.
2. **Via servidor local (opcional):**
   ```bash
   python -m http.server 8080
   ```
   E acesse **http://localhost:8080**.

Clique em **Carregar dados demo** no cabeçalho para preencher o painel instantaneamente com exemplos em todos os status.

---

## Publicação no GitHub Pages

O projeto já está estruturado com `index.html` na raiz:
1. No GitHub, acesse **Settings → Pages**.
2. Em **Build and deployment**, selecione `Deploy from a branch`, branch `main` e pasta `/ (root)`.

---

## Próximas Evoluções (Roadmap)

- Backend REST (Node.js ou FastAPI) com persistência em PostgreSQL
- Histórico auditável de movimentações e baixas por lote
- Alertas automáticos via Webhook / Power Automate / n8n para itens abaixo de 30%
