"use strict";

// =========================
// CONFIGURAÇÕES
// =========================

const canvas = document.getElementById("game");

const ctx = canvas.getContext("2d", {
    alpha: false,
    desynchronized: true
});

const input = document.getElementById("name");

const W = 480;
const H = 720;

const blue = "#0d2348";
const yellow = "#ffcd2d";
const white = "#ffffff";
const red = "#ff4b41";

const mobile = window.matchMedia("(pointer: coarse)").matches;

const STEP = 1 / 60;
const MAX_STEPS = 5;

let scale = 1;
let state = "menu";
let name = "";
let unlocked = false;

let hover = "";
let pressed = "";
let pressUntil = 0;

let game = null;
let buttons = [];

let particles = [];
let collisionTime = 0;

let last = 0;
let acc = 0;
let lastMusicUpdate = 0;

let resizePending = false;
let menuDirty = true;
let editandoNome = false;
let gerenciando = false;

let audioContext = null;

const soundBuffers = {};
const soundSources = {};

// =========================
// DADOS SALVOS
// =========================

let saved = {
    recorde: 0,
    campeao: "Ninguém",
    musica_ativa: true,
    efeitos_ativos: true,
    ultimo_nome: "",
    jogadores: []
};

try {
    Object.assign(
        saved,
        JSON.parse(
            localStorage.getItem("flappyPlane") || "{}"
        )
    );
} catch {}

function save() {

    try {

        localStorage.setItem(
            "flappyPlane",
            JSON.stringify(saved)
        );

    } catch {}
}

// =========================
// SISTEMA DE JOGADORES
// =========================

if (!Array.isArray(saved.jogadores)) {
    saved.jogadores = [];
}

saved.jogadores = saved.jogadores.filter(
    jogador =>
        jogador &&
        typeof jogador.nome === "string" &&
        jogador.nome.trim()
);

function encontrarJogador(nome) {

    const busca = String(nome).trim().toLowerCase();

    return saved.jogadores.find(
        jogador =>
            jogador.nome.toLowerCase() === busca
    );
}

// Recupera o recordista da versão anterior.

if (
    saved.campeao &&
    saved.campeao !== "Ninguém"
) {

    const antigo = encontrarJogador(saved.campeao);

    if (!antigo) {

        saved.jogadores.push({
            nome: saved.campeao,
            recorde: saved.recorde || 0
        });

    } else {

        antigo.recorde = Math.max(
            antigo.recorde || 0,
            saved.recorde || 0
        );
    }
}

function cadastrarJogador(nome) {

    nome = nome.trim().slice(0, 20);

    if (!nome) return null;

    let jogador = encontrarJogador(nome);

    if (!jogador) {

        jogador = {
            nome: nome,
            recorde: 0
        };

        saved.jogadores.push(jogador);
    }

    return jogador;
}

function atualizarRecordista() {

    const ranking = [...saved.jogadores].sort(
        (a, b) => b.recorde - a.recorde
    );

    if (ranking.length === 0) {

        saved.campeao = "Ninguém";
        saved.recorde = 0;

        return;
    }

    saved.campeao = ranking[0].nome;
    saved.recorde = ranking[0].recorde;
}

function salvarPontuacao(pontos) {

    const jogador = cadastrarJogador(name);

    if (!jogador) return false;

    let novoRecorde = false;

    if (pontos > jogador.recorde) {

        jogador.recorde = pontos;
        novoRecorde = true;
    }

    atualizarRecordista();

    saved.ultimo_nome = jogador.nome;

    save();
    atualizarSeletor();

    return novoRecorde;
}

// =========================
// NOME AUTOMÁTICO
// =========================

name = saved.ultimo_nome || "";

if (name && !encontrarJogador(name)) {
    name = "";
    saved.ultimo_nome = "";
}

input.value = name;

input.setAttribute("autocomplete", "off");
input.setAttribute("autocapitalize", "words");
input.setAttribute("maxlength", "20");
input.setAttribute("enterkeyhint", "go");

input.style.display = "none";

input.addEventListener("input", () => {

    name = input.value;
    menuDirty = true;
});

input.addEventListener("blur", () => {

    input.style.display = "none";
    editandoNome = false;

    if (state === "menu") {

        const jogador = encontrarJogador(name);

        if (jogador) {
            name = jogador.nome;
        } else {
            name = saved.ultimo_nome || "";
        }

        input.value = name;

        atualizarSeletor();
    }

    menuDirty = true;
});

// =========================
// SELETOR DE JOGADORES
// =========================

const seletor = document.createElement("select");

seletor.id = "seletor-jogadores";

seletor.setAttribute(
    "aria-label",
    "Selecionar jogador"
);

Object.assign(seletor.style, {

    position: "absolute",
    opacity: "0",
    cursor: "pointer",
    zIndex: "10",
    border: "none",
    fontSize: "16px",
    background: "transparent",
    display: "none"
});

input.parentElement.appendChild(seletor);

function atualizarSeletor() {

    seletor.innerHTML = "";

    const placeholder = document.createElement("option");

    placeholder.value = "";
    placeholder.textContent = "Selecione um jogador";
    placeholder.disabled = true;

    seletor.appendChild(placeholder);

    const ranking = [...saved.jogadores].sort(
        (a, b) => b.recorde - a.recorde
    );

    for (const jogador of ranking) {

        const option = document.createElement("option");

        option.value = jogador.nome;

        option.textContent =
            jogador.nome + " - " +
            jogador.recorde + " pts";

        seletor.appendChild(option);
    }

    const novo = document.createElement("option");

    novo.value = "__novo_jogador__";
    novo.textContent = "+ Novo jogador";

    seletor.appendChild(novo);

    const atual = encontrarJogador(name);

    seletor.value = atual ? atual.nome : "";

    seletor.style.display =
        state === "menu" && !editandoNome && !gerenciando
            ? "block"
            : "none";

    menuDirty = true;
}

function abrirEdicao(limpar = false) {

    editandoNome = true;

    seletor.style.display = "none";

    if (limpar) {
        name = "";
    }

    input.value = name;
    input.style.display = "block";

    input.focus();

    if (!limpar) {
        input.select();
    }

    menuDirty = true;
}

function confirmarNome() {

    const jogador = cadastrarJogador(input.value);

    if (!jogador) return false;

    name = jogador.nome;
    input.value = name;

    saved.ultimo_nome = name;

    atualizarRecordista();
    save();

    return true;
}

seletor.addEventListener("change", () => {

    unlock();

    if (seletor.value === "__novo_jogador__") {

        abrirEdicao(true);
        return;
    }

    const jogador = encontrarJogador(seletor.value);

    if (!jogador) return;

    name = jogador.nome;
    input.value = name;

    saved.ultimo_nome = name;

    save();

    menuDirty = true;
});

function posicionarSeletor() {

    const r = field();

    seletor.style.left = (r.x * scale) + "px";
    seletor.style.top = (r.y * scale) + "px";

    seletor.style.width = (r.w * scale) + "px";
    seletor.style.height = (r.h * scale) + "px";
}

// =========================
// GERENCIAMENTO DE JOGADORES
// =========================

const gerenciador = document.createElement("div");

gerenciador.id = "gerenciador-jogadores";

Object.assign(gerenciador.style, {

    position: "fixed",
    inset: "0",
    zIndex: "9999",
    background: "rgba(0,0,0,.75)",
    display: "none",
    alignItems: "center",
    justifyContent: "center",
    padding: "16px",
    boxSizing: "border-box",
    fontFamily: "Arial, sans-serif"
});

document.body.appendChild(gerenciador);

function fecharGerenciador() {

    gerenciando = false;

    gerenciador.style.display = "none";
    gerenciador.innerHTML = "";

    atualizarSeletor();
    menuDirty = true;
}

function excluirJogador(nomeJogador) {

    const jogador = encontrarJogador(nomeJogador);

    if (!jogador) return;

    const confirmar = window.confirm(
        "Deseja excluir o jogador " +
        jogador.nome +
        "?\n\nO nome e o recorde de " +
        jogador.recorde +
        " pontos serão apagados permanentemente."
    );

    if (!confirmar) return;

    saved.jogadores = saved.jogadores.filter(
        item => item !== jogador
    );

    if (name.toLowerCase() === jogador.nome.toLowerCase()) {

        name = "";
        input.value = "";
    }

    if (
        saved.ultimo_nome.toLowerCase() ===
        jogador.nome.toLowerCase()
    ) {
        saved.ultimo_nome = "";
    }

    atualizarRecordista();

    if (!name && saved.jogadores.length) {

        const proximo = [...saved.jogadores].sort(
            (a, b) => b.recorde - a.recorde
        )[0];

        name = proximo.nome;
        input.value = name;
        saved.ultimo_nome = name;
    }

    save();

    abrirGerenciador();
    menuDirty = true;
}

function renomearJogador(nomeJogador) {

    const jogador = encontrarJogador(nomeJogador);

    if (!jogador) return;

    const novoNome = window.prompt(
        "Digite o novo nome do jogador:",
        jogador.nome
    );

    if (novoNome === null) return;

    const nomeLimpo = novoNome.trim().slice(0, 20);

    if (!nomeLimpo) return;

    const existente = encontrarJogador(nomeLimpo);

    if (existente && existente !== jogador) {

        window.alert(
            "Já existe um jogador com esse nome."
        );

        return;
    }

    const nomeAntigo = jogador.nome;

    jogador.nome = nomeLimpo;

    if (
        name.toLowerCase() === nomeAntigo.toLowerCase()
    ) {

        name = nomeLimpo;
        input.value = name;
    }

    if (
        saved.ultimo_nome.toLowerCase() ===
        nomeAntigo.toLowerCase()
    ) {
        saved.ultimo_nome = nomeLimpo;
    }

    atualizarRecordista();
    save();

    abrirGerenciador();
    menuDirty = true;
}

function abrirGerenciador() {

    gerenciando = true;

    seletor.style.display = "none";
    input.style.display = "none";

    gerenciador.innerHTML = "";
    gerenciador.style.display = "flex";

    const painel = document.createElement("div");

    Object.assign(painel.style, {

        width: "100%",
        maxWidth: "420px",
        maxHeight: "80vh",
        overflowY: "auto",
        background: blue,
        border: "3px solid #64beff",
        borderRadius: "22px",
        padding: "22px",
        color: white,
        boxSizing: "border-box"
    });

    const titulo = document.createElement("h2");

    titulo.textContent = "Gerenciar jogadores";

    Object.assign(titulo.style, {
        color: yellow,
        textAlign: "center",
        margin: "0 0 18px",
        fontSize: "24px"
    });

    painel.appendChild(titulo);

    const ranking = [...saved.jogadores].sort(
        (a, b) => b.recorde - a.recorde
    );

    if (!ranking.length) {

        const vazio = document.createElement("p");

        vazio.textContent = "Nenhum jogador cadastrado.";
        vazio.style.textAlign = "center";

        painel.appendChild(vazio);
    }

    for (const jogador of ranking) {

        const linha = document.createElement("div");

        Object.assign(linha.style, {

            background: "rgba(255,255,255,.08)",
            borderRadius: "12px",
            padding: "12px",
            marginBottom: "10px"
        });

        const nomeJogador = document.createElement("strong");

        nomeJogador.textContent = jogador.nome;
        nomeJogador.style.fontSize = "20px";

        linha.appendChild(nomeJogador);

        const pontos = document.createElement("p");

        pontos.textContent =
            "Recorde: " + jogador.recorde + " pts";

        pontos.style.margin = "6px 0 12px";
        pontos.style.color = yellow;

        linha.appendChild(pontos);

        const acoes = document.createElement("div");

        Object.assign(acoes.style, {
            display: "flex",
            gap: "8px"
        });

        const editar = document.createElement("button");

        editar.textContent = "Editar";

        Object.assign(editar.style, {

            flex: "1",
            background: yellow,
            color: blue,
            border: "none",
            borderRadius: "8px",
            padding: "10px",
            fontWeight: "bold",
            cursor: "pointer"
        });

        editar.onclick = () => {
            renomearJogador(jogador.nome);
        };

        const excluir = document.createElement("button");

        excluir.textContent = "Excluir";

        Object.assign(excluir.style, {

            flex: "1",
            background: red,
            color: white,
            border: "none",
            borderRadius: "8px",
            padding: "10px",
            fontWeight: "bold",
            cursor: "pointer"
        });

        excluir.onclick = () => {
            excluirJogador(jogador.nome);
        };

        acoes.appendChild(editar);
        acoes.appendChild(excluir);

        linha.appendChild(acoes);
        painel.appendChild(linha);
    }

    const fechar = document.createElement("button");

    fechar.textContent = "VOLTAR";

    Object.assign(fechar.style, {

        width: "100%",
        marginTop: "10px",
        background: yellow,
        color: blue,
        border: "none",
        borderRadius: "12px",
        padding: "14px",
        fontWeight: "bold",
        fontSize: "18px",
        cursor: "pointer"
    });

    fechar.onclick = fecharGerenciador;

    painel.appendChild(fechar);
    gerenciador.appendChild(painel);
}

// =========================
// IMAGENS
// =========================

const imgs = {};
const graphicCache = new Map();

let backgroundCache = null;

function createLayer(w, h) {

    const layer = document.createElement("canvas");

    layer.width = w;
    layer.height = h;

    return layer;
}

function prepareBackground() {

    const img = imgs.fundo;

    if (!img || !img.complete || !img.naturalWidth) {
        return;
    }

    backgroundCache = createLayer(W, H);

    const layerCtx = backgroundCache.getContext("2d", {
        alpha: false
    });

    layerCtx.drawImage(img, 0, 0, W, H);
}

for (const n of [
    "fundo",
    "aviao",
    "logo",
    "nuvem_superior",
    "nuvem_inferior"
]) {

    const img = new Image();

    img.decoding = "async";

    img.onload = () => {

        if (n === "fundo") {
            prepareBackground();
        }

        menuDirty = true;
    };

    imgs[n] = img;
    img.src = "imagens/" + n + ".png";
}

// =========================
// CACHE GRÁFICO
// =========================

function image(n, x, y, w, h) {

    const img = imgs[n];

    if (!img || !img.complete || !img.naturalWidth) {
        return;
    }

    if (n === "fundo" && backgroundCache) {

        ctx.drawImage(backgroundCache, x, y, w, h);
        return;
    }

    const key = n + "_" + w + "_" + h;

    let cached = graphicCache.get(key);

    if (!cached) {

        cached = createLayer(
            Math.max(1, Math.round(w)),
            Math.max(1, Math.round(h))
        );

        const cacheCtx = cached.getContext("2d");

        cacheCtx.imageSmoothingEnabled = true;
        cacheCtx.imageSmoothingQuality = "low";

        cacheCtx.drawImage(
            img,
            0,
            0,
            cached.width,
            cached.height
        );

        graphicCache.set(key, cached);
    }

    ctx.drawImage(cached, x, y, w, h);
}

// =========================
// ÁUDIO
// =========================

const audio = {};

for (const n of ["ponto", "colisao"]) {

    const a = new Audio("audio/" + n + ".ogg");

    a.preload = "auto";
    a.playsInline = true;

    audio[n] = a;
}

audio.ponto.volume = 0.65;
audio.colisao.volume = 0.85;

const soundVolumes = {
    ponto: 0.65,
    colisao: 0.85
};

async function prepareSounds() {

    try {

        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) return;

        audioContext = new AudioContextClass({
            latencyHint: "interactive"
        });

        if (audioContext.state === "suspended") {
            await audioContext.resume();
        }

        await Promise.all(
            ["ponto", "colisao"].map(async n => {

                try {

                    const response = await fetch(
                        "audio/" + n + ".ogg"
                    );

                    if (!response.ok) return;

                    const data = await response.arrayBuffer();

                    soundBuffers[n] =
                        await audioContext.decodeAudioData(data);

                } catch {}
            })
        );

    } catch {}
}

function sound(n) {

    if (!unlocked || !saved.efeitos_ativos) {
        return;
    }

    if (
        audioContext &&
        audioContext.state === "running" &&
        soundBuffers[n]
    ) {

        try {

            if (soundSources[n]) {

                try {
                    soundSources[n].stop();
                } catch {}
            }

            const source =
                audioContext.createBufferSource();

            const gain =
                audioContext.createGain();

            source.buffer = soundBuffers[n];
            gain.gain.value = soundVolumes[n];

            source.connect(gain);
            gain.connect(audioContext.destination);

            source.onended = () => {

                source.disconnect();
                gain.disconnect();
            };

            soundSources[n] = source;

            source.start(0);
            return;

        } catch {}
    }

    const a = audio[n];

    a.currentTime = 0;
    a.play().catch(() => {});
}

function stopSounds() {

    for (const n of ["ponto", "colisao"]) {

        audio[n].pause();

        if (soundSources[n]) {

            try {
                soundSources[n].stop();
            } catch {}

            soundSources[n] = null;
        }
    }
}

// =========================
// MÚSICA COM LOOP SUAVE
// =========================

const tracks = [
    new Audio("audio/musica.ogg"),
    new Audio("audio/musica.ogg")
];

const MUSIC_VOLUME = 0.25;
const FADE_DURATION = 1.5;

let currentTrack = 0;
let fading = false;
let musicPlaying = false;

for (const track of tracks) {

    track.preload = "auto";
    track.playsInline = true;
    track.volume = 0;
}

function music() {

    const shouldPlay =
        unlocked &&
        saved.musica_ativa &&
        !document.hidden &&
        state !== "pause" &&
        state !== "over" &&
        state !== "collision";

    if (!shouldPlay) {

        musicPlaying = false;

        for (const track of tracks) {

            if (!track.paused) {
                track.pause();
            }
        }

        return;
    }

    if (musicPlaying) return;

    musicPlaying = true;

    if (!fading) {
        tracks[currentTrack].volume = MUSIC_VOLUME;
    }

    tracks[currentTrack].play().catch(() => {
        musicPlaying = false;
    });

    if (fading) {
        tracks[1 - currentTrack].play().catch(() => {});
    }
}

function updateMusic() {

    if (!musicPlaying) return;

    const current = tracks[currentTrack];
    const next = tracks[1 - currentTrack];

    if (
        !Number.isFinite(current.duration) ||
        current.duration <= 0
    ) {
        return;
    }

    const remaining =
        current.duration - current.currentTime;

    const fadeLength = Math.min(
        FADE_DURATION,
        current.duration / 3
    );

    if (!fading && remaining <= fadeLength) {

        fading = true;

        next.currentTime = 0;
        next.volume = 0;

        next.play().catch(() => {});
    }

    if (fading) {

        const progress = Math.max(
            0,
            Math.min(1, 1 - remaining / fadeLength)
        );

        current.volume =
            MUSIC_VOLUME * Math.cos(
                progress * Math.PI / 2
            );

        next.volume =
            MUSIC_VOLUME * Math.sin(
                progress * Math.PI / 2
            );

        if (remaining <= 0.03 || current.ended) {

            current.pause();
            current.currentTime = 0;
            current.volume = 0;

            currentTrack = 1 - currentTrack;

            tracks[currentTrack].volume = MUSIC_VOLUME;

            fading = false;
        }
    }
}

function unlock() {

    if (!unlocked) {

        unlocked = true;

        prepareSounds();
        music();
    }

    if (
        audioContext &&
        audioContext.state === "suspended"
    ) {
        audioContext.resume().catch(() => {});
    }
}

// =========================
// RESOLUÇÃO
// =========================

function resize() {

    const bounds = canvas.getBoundingClientRect();

    if (!bounds.width || !bounds.height) return;

    if (canvas.width !== W || canvas.height !== H) {

        canvas.width = W;
        canvas.height = H;
    }

    scale = bounds.width / W;

    ctx.setTransform(1, 0, 0, 1, 0, 0);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "low";

    positionInput();
    posicionarSeletor();

    menuDirty = true;
}

function field() {

    return {
        x: W / 2 - 165,
        y: 390,
        w: 330,
        h: 50
    };
}

function positionInput() {

    const r = field();

    input.style.left = (r.x * scale) + "px";
    input.style.top = (r.y * scale) + "px";

    input.style.width = (r.w * scale) + "px";
    input.style.height = (r.h * scale) + "px";

    input.style.fontSize =
        Math.max(16, 26 * scale) + "px";
}

window.addEventListener("resize", () => {
    resizePending = true;
});

if (typeof ResizeObserver !== "undefined") {

    const observer = new ResizeObserver(() => {
        resizePending = true;
    });

    observer.observe(canvas);
}

resize();
atualizarSeletor();

// =========================
// DESENHO
// =========================

function rect(x, y, w, h, r, fill, stroke) {

    ctx.beginPath();

    if (typeof ctx.roundRect === "function") {

        ctx.roundRect(x, y, w, h, r);

    } else {

        ctx.moveTo(x + r, y);

        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);

        ctx.closePath();
    }

    if (fill) {

        ctx.fillStyle = fill;
        ctx.fill();
    }

    if (stroke) {

        ctx.strokeStyle = stroke;
        ctx.lineWidth = 3;
        ctx.stroke();
    }
}

function text(
    t, x, y, size,
    color = white,
    outline = false
) {

    ctx.font = `bold ${size}px Arial, sans-serif`;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (outline) {

        ctx.strokeStyle = blue;
        ctx.lineWidth = 4;

        ctx.strokeText(t, x, y);
    }

    ctx.fillStyle = color;
    ctx.fillText(t, x, y);
}

function panel(x, y, w, h) {

    rect(
        x, y, w, h, 22,
        "rgba(13,35,72,.88)",
        "#64beff"
    );
}

// =========================
// BOTÕES
// =========================

function button(
    id, label, x, y, w, h,
    icon = false,
    active = true
) {

    const over = !mobile && hover === id;

    const down =
        pressed === id &&
        performance.now() < pressUntil;

    buttons.push({ id, x, y, w, h });

    ctx.save();

    const offset = down ? 2 : 0;

    rect(
        x, y + offset,
        w, h, 14,
        icon ? blue : yellow,
        icon ? white : "#ffeb8c"
    );

    if (over && !down) {

        ctx.save();

        ctx.beginPath();

        if (typeof ctx.roundRect === "function") {
            ctx.roundRect(x, y, w, h, 14);
        } else {
            ctx.rect(x, y, w, h);
        }

        ctx.clip();

        const glow = ctx.createLinearGradient(
            0, y, 0, y + h * 0.55
        );

        glow.addColorStop(0, "rgba(255,255,255,0.38)");
        glow.addColorStop(1, "rgba(255,255,255,0)");

        ctx.fillStyle = glow;
        ctx.fillRect(x, y, w, h * 0.55);

        ctx.restore();
    }

    if (icon) {

        ctx.translate(
            x + w / 2,
            y + h / 2 + offset
        );

        ctx.strokeStyle = active ? white : "#a4b1c3";
        ctx.fillStyle = ctx.strokeStyle;

        ctx.lineWidth = 2.8;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        if (id === "music") {

            ctx.beginPath();

            ctx.moveTo(-3, 7);
            ctx.lineTo(-3, -9);
            ctx.lineTo(9, -12);
            ctx.lineTo(9, 4);

            ctx.stroke();

            ctx.beginPath();
            ctx.ellipse(-7, 8, 5, 3.5, -0.3, 0, Math.PI * 2);
            ctx.fill();

            ctx.beginPath();
            ctx.ellipse(5, 5, 5, 3.5, -0.3, 0, Math.PI * 2);
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(-3, -5);
            ctx.lineTo(9, -8);
            ctx.stroke();
        }

        if (id === "effects") {

            ctx.beginPath();

            ctx.moveTo(-12, -4);
            ctx.lineTo(-7, -4);
            ctx.lineTo(0, -10);
            ctx.lineTo(0, 10);
            ctx.lineTo(-7, 4);
            ctx.lineTo(-12, 4);

            ctx.closePath();
            ctx.fill();

            ctx.beginPath();
            ctx.arc(0, 0, 7, -0.9, 0.9);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0, 0, 13, -0.8, 0.8);
            ctx.stroke();
        }

        if (id === "pause") {

            ctx.fillRect(-7, -9, 5, 18);
            ctx.fillRect(3, -9, 5, 18);
        }

        if (!active) {

            ctx.strokeStyle = red;
            ctx.lineWidth = 3;

            ctx.beginPath();
            ctx.moveTo(-12, 12);
            ctx.lineTo(12, -12);
            ctx.stroke();
        }

    } else {

        text(
            label,
            x + w / 2,
            y + h / 2 + 1 + offset,
            id === "players" ? 19 : 29,
            blue
        );
    }

    ctx.restore();
}

// =========================
// EXPLOSÃO
// =========================

function explosion(x, y) {

    particles = [];

    const colors = [
        "#ffcd2d",
        "#ff9d00",
        "#ff6b21",
        "#ffffff",
        "#ffe680"
    ];

    for (let i = 0; i < 35; i++) {

        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 6;

        particles.push({

            x: x,
            y: y,

            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,

            size: 4 + Math.random() * 9,
            life: 0.35 + Math.random() * 0.3,

            color: colors[
                Math.floor(Math.random() * colors.length)
            ]
        });
    }
}

function updateExplosion(dt) {

    for (let i = particles.length - 1; i >= 0; i--) {

        const p = particles[i];

        p.x += p.vx * dt * 60;
        p.y += p.vy * dt * 60;

        p.vy += 0.12 * dt * 60;
        p.life -= dt;

        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }
}

function drawExplosion() {

    for (const p of particles) {

        ctx.globalAlpha = Math.min(1, p.life * 3);
        ctx.fillStyle = p.color;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.globalAlpha = 1;
}

// =========================
// JOGABILIDADE
// =========================

function cloud() {

    return {
        x: W,
        previousX: W,
        top: 120 + Math.floor(Math.random() * 26) * 10,
        passed: false
    };
}

function start() {

    if (!name.trim()) {

        abrirEdicao(true);
        return;
    }

    if (editandoNome) {

        if (!confirmarNome()) return;
    }

    const jogador = cadastrarJogador(name);

    if (!jogador) return;

    name = jogador.nome;
    input.value = name;

    saved.ultimo_nome = name;

    atualizarRecordista();
    save();

    editandoNome = false;

    input.blur();
    input.style.display = "none";

    seletor.style.display = "none";

    particles = [];
    collisionTime = 0;

    acc = 0;
    last = 0;

    game = {

        y: 360,
        previousY: 360,

        v: -6.7,

        angle: 5,
        previousAngle: 5,

        clouds: [cloud()],
        score: 0,
        speed: 3.4,
        record: false
    };

    state = "play";

    music();
}

function end() {

    if (state !== "play") return;

    state = "collision";

    music();
    sound("colisao");

    collisionTime = 0.45;

    explosion(108, game.y);

    game.record = salvarPontuacao(game.score);
}

function menu() {

    state = "menu";

    particles = [];
    collisionTime = 0;

    acc = 0;
    last = 0;

    editandoNome = false;

    input.style.display = "none";

    menuDirty = true;

    atualizarSeletor();
    music();
}

function pause() {

    if (state === "play") {

        state = "pause";

    } else if (state === "pause") {

        state = "play";
    }

    acc = 0;
    last = 0;

    menuDirty = true;

    music();
}

// =========================
// FÍSICA
// =========================

function update() {

    const g = game;

    g.previousY = g.y;
    g.previousAngle = g.angle;

    g.v += 0.36;
    g.y += g.v;

    g.angle += (
        Math.max(-35, Math.min(25, -g.v * 3))
        - g.angle
    ) * 0.18;

    if (g.y < 33 || g.y > H - 33) {

        end();
        return;
    }

    for (const c of g.clouds) {

        c.previousX = c.x;
        c.x -= g.speed;

        const collisionX =
            108 + 36 > c.x + 12 &&
            108 - 36 < c.x + 120;

        const collisionY =
            g.y - 26 < c.top - 9 ||
            g.y + 26 > c.top + 230 + 9;

        if (collisionX && collisionY) {

            end();
            return;
        }

        const direitaAviao = 108 + 36;
        const direitaNuvem = c.x + 132;

        if (
            !c.passed &&
            direitaNuvem <= direitaAviao
        ) {

            c.passed = true;

            g.score++;

            sound("ponto");

            g.speed = Math.min(
                6.5,
                3.4 + g.score * 0.1
            );
        }
    }

    if (
        g.clouds.length === 0 ||
        g.clouds[g.clouds.length - 1].x <= W - 340
    ) {

        g.clouds.push(cloud());
    }

    while (
        g.clouds.length > 0 &&
        g.clouds[0].x <= -132
    ) {

        g.clouds.shift();
    }
}

// =========================
// INTERPOLAÇÃO
// =========================

function lerp(a, b, t) {
    return a + (b - a) * t;
}

// =========================
// TELA DE JOGO
// =========================

function drawGame(alpha) {

    const g = game;

    if (!g) return;

    for (const c of g.clouds) {

        const x = state === "play"
            ? lerp(c.previousX, c.x, alpha)
            : c.x;

        image(
            "nuvem_superior",
            x, 0,
            132, c.top
        );

        image(
            "nuvem_inferior",
            x, c.top + 230,
            132, H - c.top - 230
        );
    }

    if (state !== "collision") {

        const y = state === "play"
            ? lerp(g.previousY, g.y, alpha)
            : g.y;

        const angle = state === "play"
            ? lerp(g.previousAngle, g.angle, alpha)
            : g.angle;

        ctx.save();

        ctx.translate(108, y);

        ctx.rotate(
            -angle * Math.PI / 180
        );

        image("aviao", -47, -33, 94, 66);

        ctx.restore();
    }

    text(
        g.score,
        W / 2, 55,
        52, white, true
    );
}

// =========================
// TELA INICIAL
// =========================

function drawMenu(t) {

    const c = W / 2;

    image(
        "logo",
        c - 190, 60,
        380, 190
    );

    image(
        "aviao",
        c - 47,
        257 + Math.sin(t * 0.003) * 8,
        94, 66
    );

    text(
        "Nome do jogador",
        c, 365,
        25, white, true
    );

    if (document.activeElement !== input) {

        rect(
            c - 165, 390,
            330, 50,
            12, blue, white
        );

        text(
            name || "Selecionar jogador",
            c - 10, 415,
            25
        );

        text(
            "▼",
            c + 143, 415,
            17, yellow
        );
    }

    button(
        "play",
        "JOGAR",
        c - 165, 465,
        330, 62
    );

    text(
        mobile
            ? "Toque na tela para voar"
            : "Clique em JOGAR ou pressione ESPAÇO",
        c, 545,
        19, white, true
    );

    button(
        "players",
        "GERENCIAR JOGADORES",
        c - 140, 565,
        280, 32
    );

    panel(c - 200, 610, 400, 75);

    text(
        "RECORDISTA",
        c, 628,
        22, yellow
    );

    text(
        `${saved.campeao} - ${saved.recorde} pts`,
        c, 660,
        27
    );
}

// =========================
// PAUSA E GAME OVER
// =========================

function drawOverlay() {

    const c = W / 2;

    ctx.fillStyle = "rgba(0,0,0,.44)";
    ctx.fillRect(0, 0, W, H);

    if (state === "pause") {

        panel(c - 200, 180, 400, 420);

        text(
            "PAUSADO",
            c, 240,
            52, yellow, true
        );

        button(
            "resume",
            "CONTINUAR",
            c - 165, 325,
            330, 62
        );

        button(
            "menu",
            "MENU",
            c - 165, 500,
            330, 62
        );

    } else if (state === "over") {

        panel(c - 200, 110, 400, 490);

        text(
            "GAME OVER",
            c, 165,
            52, red, true
        );

        text(name, c, 225, 30);

        text(
            "Pontuação: " + game.score,
            c, 280,
            30
        );

        const jogador = encontrarJogador(name);

        text(
            "Seu recorde: " + (jogador?.recorde || 0),
            c, 330,
            30, yellow
        );

        if (game.record) {

            text(
                "NOVO RECORDE PESSOAL!",
                c, 375,
                24, yellow, true
            );
        }

        button(
            "again",
            "JOGAR NOVAMENTE",
            c - 165, 410,
            330, 62
        );

        button(
            "menu",
            "MENU",
            c - 165, 500,
            330, 62
        );
    }
}

// =========================
// DESENHO PRINCIPAL
// =========================

function draw(t, alpha = 1) {

    buttons.length = 0;

    ctx.fillStyle = "#45b8ed";
    ctx.fillRect(0, 0, W, H);

    ctx.save();

    if (state === "collision") {

        const intensity = collisionTime * 12;

        ctx.translate(
            (Math.random() - 0.5) * intensity,
            (Math.random() - 0.5) * intensity
        );
    }

    image("fundo", 0, 0, W, H);

    if (state === "menu") {

        drawMenu(t);

    } else {

        drawGame(alpha);

        if (state === "collision") {
            drawExplosion();
        }

        if (state === "pause" || state === "over") {
            drawOverlay();
        }

        if (state === "play") {

            button(
                "pause", "",
                15, 15,
                45, 45,
                true
            );
        }
    }

    ctx.restore();

    if (state !== "collision") {

        button(
            "music", "",
            W - 116, 15,
            45, 45,
            true,
            saved.musica_ativa
        );

        button(
            "effects", "",
            W - 60, 15,
            45, 45,
            true,
            saved.efeitos_ativos
        );
    }
}

// =========================
// CLIQUES E TOQUES
// =========================

function hit(x, y) {

    return buttons.find(b =>
        x >= b.x &&
        x <= b.x + b.w &&
        y >= b.y &&
        y <= b.y + b.h
    )?.id || "";
}

function point(e) {

    const r = canvas.getBoundingClientRect();

    return {
        x: (e.clientX - r.left) * W / r.width,
        y: (e.clientY - r.top) * H / r.height
    };
}

canvas.addEventListener("pointermove", e => {

    if (e.pointerType === "touch") return;

    const p = point(e);
    const previousHover = hover;

    hover = hit(p.x, p.y);

    canvas.style.cursor =
        hover ? "pointer" : "default";

    if (hover !== previousHover) {
        menuDirty = true;
    }
});

canvas.addEventListener("pointerleave", () => {

    hover = "";
    menuDirty = true;
});

canvas.addEventListener("pointerdown", e => {

    e.preventDefault();

    if (!e.isPrimary || gerenciando) return;

    unlock();

    const p = point(e);
    const id = hit(p.x, p.y);

    pressed = id;
    pressUntil = performance.now() + 130;

    menuDirty = true;

    if (id === "music") {

        saved.musica_ativa = !saved.musica_ativa;

        music();
        save();

        return;
    }

    if (id === "effects") {

        saved.efeitos_ativos = !saved.efeitos_ativos;

        if (!saved.efeitos_ativos) {
            stopSounds();
        }

        save();
        return;
    }

    if (id === "players" && state === "menu") {

        abrirGerenciador();
        return;
    }

    if (id === "play" || id === "again") {

        start();

    } else if (id === "menu") {

        menu();

    } else if (id === "pause" || id === "resume") {

        pause();

    } else if (state === "play") {

        game.v = -6.7;

    } else if (state === "menu") {

        const r = field();

        if (
            p.x >= r.x &&
            p.x <= r.x + r.w &&
            p.y >= r.y &&
            p.y <= r.y + r.h
        ) {

            abrirEdicao(false);
        }
    }

}, { passive: false });

// =========================
// TECLADO
// =========================

window.addEventListener("keydown", e => {

    if (gerenciando) {

        if (e.key === "Escape") {
            fecharGerenciador();
        }

        return;
    }

    if (document.activeElement === seletor) {
        return;
    }

    if (document.activeElement === input) {

        if (e.key === "Enter") {

            e.preventDefault();

            unlock();

            if (confirmarNome()) {

                input.blur();

                atualizarSeletor();
            }
        }

        return;
    }

    if ([" ", "Escape", "p", "P"].includes(e.key)) {

        e.preventDefault();

        if (e.repeat) return;

        unlock();

        if (e.key === " ") {

            if (state === "menu" || state === "over") {

                start();

            } else if (state === "play") {

                game.v = -6.7;

            } else if (state === "pause") {

                pause();
            }

        } else if (
            state === "play" ||
            state === "pause"
        ) {

            pause();

        } else if (state === "over") {

            menu();
        }
    }
});

// =========================
// PROTEÇÃO
// =========================

document.addEventListener("contextmenu", e => {
    e.preventDefault();
});

document.addEventListener("gesturestart", e => {
    e.preventDefault();
}, { passive: false });

document.addEventListener("visibilitychange", () => {

    if (document.hidden && state === "play") {
        pause();
    }

    music();

    last = 0;
    acc = 0;

    menuDirty = true;
});

window.addEventListener("blur", () => {

    if (state === "play") {
        pause();
    }
});

// =========================
// LOOP PRINCIPAL
// =========================

function frame(t) {

    requestAnimationFrame(frame);

    if (document.hidden) {

        last = 0;
        acc = 0;

        return;
    }

    if (resizePending) {

        resizePending = false;
        resize();
    }

    if (!last) {
        last = t;
    }

    const dt = Math.min(
        (t - last) / 1000,
        0.1
    );

    last = t;

    if (t - lastMusicUpdate >= 50) {

        updateMusic();
        lastMusicUpdate = t;
    }

    if (state === "play") {

        acc += dt;

        let steps = 0;

        while (
            acc >= STEP &&
            state === "play" &&
            steps < MAX_STEPS
        ) {

            update();

            acc -= STEP;
            steps++;
        }

        if (steps >= MAX_STEPS) {
            acc = acc % STEP;
        }

    } else {

        acc = 0;
    }

    if (state === "collision") {

        collisionTime -= dt;

        updateExplosion(dt);

        if (collisionTime <= 0) {

            state = "over";
            particles = [];

            menuDirty = true;

            music();
        }
    }

    const alpha = Math.max(
        0,
        Math.min(1, acc / STEP)
    );

    if (state === "pause" || state === "over") {

        if (menuDirty || pressed) {

            draw(t, alpha);

            menuDirty = false;

            if (t >= pressUntil) {
                pressed = "";
            }
        }

        return;
    }

    draw(t, alpha);

    menuDirty = false;

    if (pressed && t >= pressUntil) {
        pressed = "";
    }
}

requestAnimationFrame(frame);
