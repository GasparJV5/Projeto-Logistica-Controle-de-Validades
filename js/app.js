"use strict";

const DB_KEY = "validalog_pro_consolidado";
const STATUS_LABELS = {
  EM_DIA: "Em dia",
  CRITICO: "Crítico",
  VENCIDO: "Vencido",
};

const $ = (id) => document.getElementById(id);

let activeExchangeItem = null;

function generateId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function esc(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[m]));
}

function hojeZeroHora() {
  const h = new Date();
  h.setHours(0, 0, 0, 0);
  return h;
}

function parseDateBR(yyyyMmDd) {
  if (!yyyyMmDd || typeof yyyyMmDd !== "string") return null;
  const parts = yyyyMmDd.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  dt.setHours(0, 0, 0, 0);
  return dt;
}

function formatDateBR(yyyyMmDd) {
  const d = parseDateBR(yyyyMmDd);
  return d ? d.toLocaleDateString("pt-BR") : "-";
}

function isoOffsetDays(days) {
  const d = hojeZeroHora();
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function setFeedback(text, type) {
  const box = $("formFeedback");
  if (!text) {
    box.textContent = "";
    box.className = "feedback hidden";
    return;
  }
  box.textContent = text;
  box.className = `feedback ${type}`;
}

function getDados() {
  try {
    const raw = JSON.parse(localStorage.getItem(DB_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch (e) {
    return [];
  }
}

function salvarDados(lista) {
  localStorage.setItem(DB_KEY, JSON.stringify(lista));
  render();
}

function calcularIndicadores(fabricacao, validade) {
  const hoje = hojeZeroHora();
  const fab = parseDateBR(fabricacao);
  const val = parseDateBR(validade);

  if (!fab || !val) {
    return {
      status: "VENCIDO",
      totalDias: 0,
      diasRestantes: 0,
      percentualConsumido: 100,
      limiteCritico: null,
    };
  }

  const diffTotal = val - fab;
  const totalDias = Math.floor(diffTotal / 86400000);

  if (diffTotal <= 0) {
    return {
      status: "VENCIDO",
      totalDias: 0,
      diasRestantes: 0,
      percentualConsumido: 100,
      limiteCritico: val,
    };
  }

  const diffRestante = val - hoje;
  const diasRestantes = Math.ceil(diffRestante / 86400000);
  const percentualConsumido = Math.min(
    Math.max(Math.floor(((hoje - fab) / diffTotal) * 100), 0),
    100
  );

  let status = "EM_DIA";
  if (hoje >= val) {
    status = "VENCIDO";
  } else if (diffRestante / diffTotal <= 0.3) {
    status = "CRITICO";
  }

  const margemCriticaDias = Math.floor(totalDias * 0.3);
  const limiteCritico = new Date(val);
  limiteCritico.setDate(val.getDate() - margemCriticaDias);

  return {
    status,
    totalDias,
    diasRestantes,
    percentualConsumido,
    limiteCritico,
  };
}

function validarCampos(item) {
  if (!item.produto || !item.fabricacao || !item.validade) {
    return "Preencha os campos obrigatórios: Produto, Fabricação e Validade.";
  }

  const fab = parseDateBR(item.fabricacao);
  const val = parseDateBR(item.validade);
  if (!fab || !val) return "Datas inválidas.";
  if (fab >= val) return "A data de fabricação deve ser menor que a validade.";

  if (item.quantidade !== "" && item.quantidade !== null && item.quantidade !== undefined) {
    const qty = Number(item.quantidade);
    if (!Number.isFinite(qty) || qty < 0) {
      return "Informe uma quantidade válida (maior ou igual a zero).";
    }
  }

  return "";
}

function existePossivelDuplicidade(item, lista, ignoreId = "") {
  const nfNormalizada = (item.nf || "").trim().toUpperCase();
  const loteNormalizado = (item.lote || "").trim().toUpperCase();
  const produtoNormalizado = (item.produto || "").trim().toUpperCase();

  return lista.some(
    (x) =>
      x.id !== ignoreId &&
      x.ativo !== false &&
      (x.produto || "").trim().toUpperCase() === produtoNormalizado &&
      x.fabricacao === item.fabricacao &&
      x.validade === item.validade &&
      (x.lote || "").trim().toUpperCase() === loteNormalizado &&
      (x.nf || "").trim().toUpperCase() === nfNormalizada
  );
}

function limparFormulario() {
  $("editingId").value = "";
  $("nf").value = "";
  $("produto").value = "";
  $("lote").value = "";
  $("quantidade").value = "";
  $("fabricacao").value = "";
  $("validade").value = "";
  $("observacao").value = "";
  $("formTitle").textContent = "Novo item";
  $("btnSalvar").textContent = "Salvar item";
  $("btnCancelarEdicao").classList.add("hidden");
}

function salvarItem(event) {
  event.preventDefault();
  setFeedback("", "");

  const editingId = $("editingId").value.trim();
  const rawQty = $("quantidade").value.trim();
  const itemPayload = {
    nf: $("nf").value.trim(),
    produto: $("produto").value.trim(),
    lote: $("lote").value.trim(),
    quantidade: rawQty === "" ? null : Number(rawQty),
    fabricacao: $("fabricacao").value,
    validade: $("validade").value,
    observacao: $("observacao").value.trim(),
  };

  const erro = validarCampos(itemPayload);
  if (erro) {
    setFeedback(erro, "error");
    return;
  }

  const lista = getDados();

  if (existePossivelDuplicidade(itemPayload, lista, editingId)) {
    const continuar = confirm("Foi encontrada possível duplicidade para este item. Deseja salvar mesmo assim?");
    if (!continuar) return;
  }

  if (editingId) {
    const existing = lista.find((x) => x.id === editingId);
    if (!existing) {
      setFeedback("Item não encontrado para edição.", "error");
      return;
    }
    Object.assign(existing, itemPayload, { atualizadoEm: new Date().toISOString() });
    salvarDados(lista);
    limparFormulario();
    setFeedback("Item atualizado com sucesso.", "success");
    return;
  }

  lista.push({
    id: generateId(),
    ...itemPayload,
    ativo: true,
    criadoEm: new Date().toISOString(),
  });
  salvarDados(lista);
  limparFormulario();
  setFeedback("Item salvo com sucesso.", "success");
  $("produto").focus();
}

function editarItem(id) {
  const item = getDados().find((x) => x.id === id);
  if (!item) return;

  $("editingId").value = item.id;
  $("nf").value = item.nf || "";
  $("produto").value = item.produto || "";
  $("lote").value = item.lote || "";
  $("quantidade").value = item.quantidade ?? "";
  $("fabricacao").value = item.fabricacao || "";
  $("validade").value = item.validade || "";
  $("observacao").value = item.observacao || "";
  $("formTitle").textContent = `Editando: ${item.produto}`;
  $("btnSalvar").textContent = "Atualizar item";
  $("btnCancelarEdicao").classList.remove("hidden");
  setFeedback("", "");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function alternarStatusAtivo(id) {
  const lista = getDados();
  const item = lista.find((x) => x.id === id);
  if (!item) return;

  const isActive = item.ativo !== false;
  const msg = isActive
    ? "Deseja inativar este item? Ele sairá da contagem ativa."
    : "Deseja reativar este item para a contagem ativa?";
  if (!confirm(msg)) return;

  item.ativo = !isActive;
  if (item.ativo) {
    delete item.inativadoEm;
  } else {
    item.inativadoEm = new Date().toISOString();
  }
  salvarDados(lista);
}

function excluirItemPermanente(id) {
  if (!confirm("Excluir permanentemente este item do histórico local?")) return;
  const lista = getDados().filter((x) => x.id !== id);
  salvarDados(lista);
}

function getDadosFiltrados() {
  const termo = ($("busca")?.value || "").trim().toLowerCase();
  const filtroStatus = $("filtroStatus")?.value || "TODOS";
  const mostrarInativos = Boolean($("mostrarInativos")?.checked);

  return getDados()
    .filter((x) => (mostrarInativos ? true : x.ativo !== false))
    .filter((x) => {
      if (!termo) return true;
      return (
        (x.produto || "").toLowerCase().includes(termo) ||
        (x.lote || "").toLowerCase().includes(termo) ||
        (x.nf || "").toLowerCase().includes(termo) ||
        (x.observacao || "").toLowerCase().includes(termo)
      );
    })
    .filter((x) => {
      if (filtroStatus === "TODOS") return true;
      return calcularIndicadores(x.fabricacao, x.validade).status === filtroStatus;
    });
}

function montarPainel(contagem) {
  $("painel").innerHTML = `
    <div class="panel stat total">
      <small>Total ativo</small>
      <b>${contagem.total}</b>
    </div>
    <div class="panel stat ok">
      <small>Em dia</small>
      <b>${contagem.emDia}</b>
    </div>
    <div class="panel stat critico">
      <small>Crítico (&le; 30%)</small>
      <b>${contagem.critico}</b>
    </div>
    <div class="panel stat vencido">
      <small>Vencido</small>
      <b>${contagem.vencido}</b>
    </div>
  `;
}

function criarCard(item, info) {
  const corBarra =
    info.status === "EM_DIA"
      ? "var(--success)"
      : info.status === "CRITICO"
      ? "var(--warning)"
      : "var(--danger)";

  const nfTexto = item.nf ? `NF ${esc(item.nf)}` : "NF não informada";
  const loteTexto = item.lote ? `Lote ${esc(item.lote)}` : "Sem lote";
  const qtdTexto =
    item.quantidade !== null && item.quantidade !== undefined && item.quantidade !== ""
      ? `${Number(item.quantidade)} un.`
      : "Não informada";
  const limiteCriticoTexto = info.limiteCritico
    ? info.limiteCritico.toLocaleDateString("pt-BR")
    : "-";
  const diasRestantesTexto =
    info.status === "VENCIDO"
      ? `Vencido há ${Math.abs(info.diasRestantes)} dia(s)`
      : `${info.diasRestantes} dia(s) restante(s)`;

  const isActive = item.ativo !== false;
  const showLetter = info.status === "CRITICO" || info.status === "VENCIDO";

  return `
    <div class="item ${info.status} ${isActive ? "" : "inativo"}">
      <div class="row">
        <span class="badge">${nfTexto}</span>
        <span class="badge">${loteTexto}</span>
        <span class="badge">${STATUS_LABELS[info.status]}</span>
        ${isActive ? "" : '<span class="badge inactive-badge">Inativo</span>'}
      </div>

      <div class="item-title">${esc(item.produto).toUpperCase()}</div>

      <div class="meta-grid">
        <div><strong>Fabricação:</strong><br>${formatDateBR(item.fabricacao)}</div>
        <div><strong>Validade:</strong><br>${formatDateBR(item.validade)}</div>
        <div><strong>Vida útil / Qtd:</strong><br>${info.totalDias} dia(s) · ${qtdTexto}</div>
        <div><strong>Limite crítico (30%):</strong><br>${limiteCriticoTexto}</div>
      </div>

      <div class="progress">
        <div class="bar" style="width:${info.percentualConsumido}%; background:${corBarra};"></div>
      </div>

      <div class="row">
        <small class="muted">Consumido: ${info.percentualConsumido}%</small>
        <small class="muted">${diasRestantesTexto}</small>
      </div>

      ${item.observacao ? `<p class="muted" style="margin-top:10px;">Obs.: ${esc(item.observacao)}</p>` : ""}

      <div class="actions no-print">
        <button type="button" class="btn btn-light" data-action="editar" data-id="${esc(item.id)}">Editar</button>
        ${
          showLetter
            ? `<button type="button" class="btn btn-warning" data-action="carta" data-id="${esc(item.id)}">Carta de Troca</button>`
            : ""
        }
        <button type="button" class="btn ${isActive ? "btn-danger" : "btn-primary"}" data-action="alternar" data-id="${esc(item.id)}">
          ${isActive ? "Inativar" : "Reativar"}
        </button>
        ${
          !isActive
            ? `<button type="button" class="btn btn-danger" data-action="excluir" data-id="${esc(item.id)}">Excluir</button>`
            : ""
        }
      </div>
    </div>
  `;
}

function render() {
  const colEmDia = $("colEmDia");
  const colCritico = $("colCritico");
  const colVencido = $("colVencido");
  colEmDia.innerHTML = "";
  colCritico.innerHTML = "";
  colVencido.innerHTML = "";

  const lista = getDadosFiltrados().sort(
    (a, b) => (parseDateBR(a.validade)?.getTime() || 0) - (parseDateBR(b.validade)?.getTime() || 0)
  );

  const contagem = { total: 0, emDia: 0, critico: 0, vencido: 0 };

  lista.forEach((item) => {
    const info = calcularIndicadores(item.fabricacao, item.validade);
    const isActive = item.ativo !== false;

    if (isActive) {
      contagem.total++;
      if (info.status === "EM_DIA") contagem.emDia++;
      if (info.status === "CRITICO") contagem.critico++;
      if (info.status === "VENCIDO") contagem.vencido++;
    }

    const html = criarCard(item, info);
    if (info.status === "EM_DIA") colEmDia.insertAdjacentHTML("beforeend", html);
    if (info.status === "CRITICO") colCritico.insertAdjacentHTML("beforeend", html);
    if (info.status === "VENCIDO") colVencido.insertAdjacentHTML("beforeend", html);
  });

  montarPainel(contagem);

  if (!colEmDia.children.length) colEmDia.innerHTML = `<div class="empty">Nenhum item em dia.</div>`;
  if (!colCritico.children.length) colCritico.innerHTML = `<div class="empty">Nenhum item em estado crítico.</div>`;
  if (!colVencido.children.length) colVencido.innerHTML = `<div class="empty">Nenhum item vencido.</div>`;
}

function atualizarTextoCarta() {
  if (!activeExchangeItem) return;
  const info = calcularIndicadores(activeExchangeItem.fabricacao, activeExchangeItem.validade);
  const fornecedor = ($("cartaFornecedor").value || "").trim() || "[Nome do Fornecedor]";
  const responsavel = ($("cartaResponsavel").value || "").trim() || "[Responsável pelo Controle de Estoque]";
  const hoje = new Date().toLocaleDateString("pt-BR");
  const qtd =
    activeExchangeItem.quantidade !== null && activeExchangeItem.quantidade !== undefined && activeExchangeItem.quantidade !== ""
      ? `${activeExchangeItem.quantidade} unidade(s)`
      : "Conforme conferência física";

  $("cartaTexto").textContent = [
    `SOLICITAÇÃO DE CARTA DE TROCA / SUBSTITUIÇÃO DE LOTE`,
    `Data de emissão: ${hoje}`,
    ``,
    `À: ${fornecedor}`,
    ``,
    `Prezados,`,
    ``,
    `Solicitamos avaliação para emissão de Carta de Troca referente ao material abaixo, identificado em monitoramento preventivo com vida útil restante crítica (${100 - info.percentualConsumido}% restante / status: ${STATUS_LABELS[info.status]}):`,
    ``,
    `- Produto: ${activeExchangeItem.produto}`,
    `- Nota Fiscal: ${activeExchangeItem.nf || "Não informada"}`,
    `- Lote: ${activeExchangeItem.lote || "Não informado"}`,
    `- Quantidade: ${qtd}`,
    `- Fabricação: ${formatDateBR(activeExchangeItem.fabricacao)}`,
    `- Validade: ${formatDateBR(activeExchangeItem.validade)}`,
    `- Dias restantes: ${info.status === "VENCIDO" ? "Vencido" : `${info.diasRestantes} dia(s)`}`,
    activeExchangeItem.observacao ? `- Observação: ${activeExchangeItem.observacao}` : null,
    ``,
    `Aguardamos retorno com autorização e orientação logística para recolhimento/substituição.`,
    ``,
    `Atenciosamente,`,
    `${responsavel}`,
  ]
    .filter((line) => line !== null)
    .join("\n");
}

function abrirCartaTroca(id) {
  const item = getDados().find((x) => x.id === id);
  if (!item) return;
  activeExchangeItem = item;
  atualizarTextoCarta();
  $("exchangeDialog").showModal();
}

function imprimirRelatorio() {
  const termo = ($("busca").value || "").trim();
  const status = $("filtroStatus").value;
  const agora = new Date();

  $("printInfo").textContent =
    `Gerado em ${agora.toLocaleDateString("pt-BR")} às ${agora.toLocaleTimeString("pt-BR")} ` +
    `| Status: ${status} ` +
    `${termo ? `| Busca: "${termo}"` : "| Sem busca"}`;

  window.print();
}

function csvCell(value) {
  const text = String(value ?? "").replace(/"/g, '""');
  return `"${text}"`;
}

function exportarCSV() {
  const dados = getDadosFiltrados();
  const header = [
    "NF",
    "Produto",
    "Lote",
    "Quantidade",
    "Fabricação",
    "Validade",
    "Vida Útil (dias)",
    "Dias Restantes",
    "% Consumido",
    "Status",
    "Situação",
    "Observação",
  ];
  const rows = dados.map((item) => {
    const info = calcularIndicadores(item.fabricacao, item.validade);
    return [
      item.nf || "",
      item.produto || "",
      item.lote || "",
      item.quantidade ?? "",
      formatDateBR(item.fabricacao),
      formatDateBR(item.validade),
      info.totalDias,
      info.diasRestantes,
      `${info.percentualConsumido}%`,
      STATUS_LABELS[info.status],
      item.ativo === false ? "Inativo" : "Ativo",
      item.observacao || "",
    ]
      .map(csvCell)
      .join(";");
  });

  const csvContent = "\ufeff" + [header.map(csvCell).join(";"), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `validalog_relatorio_${isoOffsetDays(0)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function exportarJSON() {
  const dados = getDados();
  const blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `validalog_backup_${isoOffsetDays(0)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function normalizarItemImportado(raw) {
  if (!raw || typeof raw !== "object") return null;
  const produto = String(raw.produto || "").trim();
  const fabricacao = String(raw.fabricacao || "").trim();
  const validade = String(raw.validade || "").trim();
  if (!produto || !parseDateBR(fabricacao) || !parseDateBR(validade)) return null;

  return {
    id: String(raw.id || generateId()),
    nf: String(raw.nf || "").trim(),
    produto,
    lote: String(raw.lote || "").trim(),
    quantidade:
      raw.quantidade === null || raw.quantidade === undefined || raw.quantidade === ""
        ? null
        : Number(raw.quantidade),
    fabricacao,
    validade,
    observacao: String(raw.observacao || "").trim(),
    ativo: raw.ativo !== false,
    criadoEm: raw.criadoEm || new Date().toISOString(),
  };
}

function importarJSON(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const json = JSON.parse(e.target.result);
      if (!Array.isArray(json)) {
        setFeedback("Arquivo inválido. O JSON precisa conter uma lista de itens.", "error");
        return;
      }

      const validos = json.map(normalizarItemImportado).filter(Boolean);
      if (!validos.length && json.length) {
        setFeedback("Nenhum registro válido foi encontrado no JSON.", "error");
        return;
      }

      localStorage.setItem(DB_KEY, JSON.stringify(validos));
      render();
      setFeedback(`Importação concluída: ${validos.length} registro(s) carregado(s).`, "success");
    } catch (err) {
      setFeedback("Não foi possível importar. Verifique se o arquivo JSON é válido.", "error");
    } finally {
      event.target.value = "";
    }
  };
  reader.readAsText(file);
}

function carregarDadosDemo() {
  const existentes = getDados();
  if (existentes.length && !confirm("Substituir os itens atuais pelos dados fictícios de demonstração?")) {
    return;
  }

  const demo = [
    {
      id: generateId(),
      nf: "NF-10420",
      produto: "Luva Nitrílica Sem Pó (Cx 100un)",
      lote: "LT-2026-A1",
      quantidade: 48,
      fabricacao: isoOffsetDays(-60),
      validade: isoOffsetDays(300),
      observacao: "Estoque regular em prateleira B2.",
      ativo: true,
      criadoEm: new Date().toISOString(),
    },
    {
      id: generateId(),
      nf: "NF-10488",
      produto: "Álcool Gel Antisséptico 70% 500ml",
      lote: "LT-2026-B4",
      quantidade: 120,
      fabricacao: isoOffsetDays(-30),
      validade: isoOffsetDays(210),
      observacao: "Giro mensal regular.",
      ativo: true,
      criadoEm: new Date().toISOString(),
    },
    {
      id: generateId(),
      nf: "NF-10215",
      produto: "Solução Fisiológica 0,9% 500ml",
      lote: "LT-2025-C9",
      quantidade: 35,
      fabricacao: isoOffsetDays(-250),
      validade: isoOffsetDays(50),
      observacao: "Abaixo de 30% da vida útil — avaliar carta de troca.",
      ativo: true,
      criadoEm: new Date().toISOString(),
    },
    {
      id: generateId(),
      nf: "NF-10190",
      produto: "Reagente Diagnóstico Rápido",
      lote: "LT-2025-D2",
      quantidade: 12,
      fabricacao: isoOffsetDays(-160),
      validade: isoOffsetDays(20),
      observacao: "Prioridade de saída FEFO.",
      ativo: true,
      criadoEm: new Date().toISOString(),
    },
    {
      id: generateId(),
      nf: "NF-09870",
      produto: "Fita Indicadora Química Autoclave",
      lote: "LT-2024-E7",
      quantidade: 6,
      fabricacao: isoOffsetDays(-380),
      validade: isoOffsetDays(-15),
      observacao: "Segregado para descarte / devolução.",
      ativo: true,
      criadoEm: new Date().toISOString(),
    },
  ];

  salvarDados(demo);
  setFeedback("Dados de demonstração carregados com sucesso.", "success");
}

function registrarEventos() {
  $("itemForm").addEventListener("submit", salvarItem);
  $("btnCancelarEdicao").addEventListener("click", () => {
    limparFormulario();
    setFeedback("", "");
  });
  $("btnDemo").addEventListener("click", carregarDadosDemo);
  $("busca").addEventListener("input", render);
  $("filtroStatus").addEventListener("change", render);
  $("mostrarInativos").addEventListener("change", render);
  $("btnImprimir").addEventListener("click", imprimirRelatorio);
  $("btnExportarCsv").addEventListener("click", exportarCSV);
  $("btnExportarJson").addEventListener("click", exportarJSON);
  $("btnImportarJson").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", importarJSON);

  $("kanban").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    if (action === "editar") editarItem(id);
    if (action === "carta") abrirCartaTroca(id);
    if (action === "alternar") alternarStatusAtivo(id);
    if (action === "excluir") excluirItemPermanente(id);
  });

  $("cartaFornecedor").addEventListener("input", atualizarTextoCarta);
  $("cartaResponsavel").addEventListener("input", atualizarTextoCarta);
  $("btnFecharCarta").addEventListener("click", () => $("exchangeDialog").close());
  $("btnCopiarCarta").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("cartaTexto").textContent);
      alert("Carta de troca copiada para a área de transferência.");
    } catch (err) {
      alert("Não foi possível copiar automaticamente. Selecione o texto manualmente.");
    }
  });
  $("btnImprimirCarta").addEventListener("click", () => {
    document.body.classList.add("printing-letter");
    window.print();
    document.body.classList.remove("printing-letter");
  });
}

registrarEventos();
render();
