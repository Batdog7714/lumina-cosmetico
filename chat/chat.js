// Configurações públicas do projeto Firebase (seguras no cliente, protegidas por regras e App Check)
const firebaseConfig = {
  apiKey: "AIzaSyA3kjSmDzynGQ6w10ezXT3_HHD3pgNnBOA",
  authDomain: "luminachat-98717.firebaseapp.com",
  projectId: "luminachat-98717",
  storageBucket: "luminachat-98717.firebasestorage.app",
  messagingSenderId: "720610541377",
  appId: "1:720610541377:web:a5be582f7782548c9d6bc0",
  measurementId: "G-Y4VNGS22KM"
};

// Substitua pela chave de site (site key) do reCAPTCHA Enterprise configurada no Firebase App Check
const chaveRecaptcha = "6Le7iUQuAAAAAMwJJoHd0naRkMYOv_MIFc-jzUu4";

let conversa;         // Armazena a sessão ativa do chat com o modelo de IA
let carregado = false;  // Controla se o HTML do chat já foi inserido no DOM
let appCheck;         // Armazena a instância do Firebase App Check para reuso

// Cria e insere o botão que abre/fecha o widget de atendimento
const botao = document.createElement("button");
botao.id = "lumina-abrir";
botao.type = "button";
botao.textContent = "Fale com a gente";
botao.setAttribute("aria-expanded", "false");
document.body.appendChild(botao);

// Carrega o HTML do chat no primeiro clique e alterna a visibilidade da janela
botao.addEventListener("click", async () => {
  if (!carregado) {
    botao.disabled = true;
    try {
      // Requer que este arquivo seja carregado como <script type="module">
      const urlChat = new URL("./chat.html", import.meta.url);
      const resposta = await fetch(urlChat);

      if (!resposta.ok) {
        throw new Error(`Falha ao carregar o chat (HTTP ${resposta.status}).`);
      }

      const html = await resposta.text();
      document.body.insertAdjacentHTML("beforeend", html);
      configurarChat();
      carregado = true;
    } catch (erro) {
      console.error("Erro ao carregar o widget de chat:", erro);
      alert("Não foi possível abrir o atendimento.");
      return;
    } finally {
      botao.disabled = false;
    }
  }

  const janela = document.getElementById("lumina-chat");
  if (!janela) {
    console.error("Elemento #lumina-chat não encontrado no DOM.");
    return;
  }

  const vaiAbrir = janela.hidden;
  janela.hidden = !vaiAbrir;
  botao.setAttribute("aria-expanded", String(vaiAbrir));

  if (vaiAbrir) {
    document.getElementById("lumina-pergunta")?.focus();
  }
});

// Inicializa o Firebase, valida o App Check e cria a sessão de chat com o Gemini
async function iniciarIA() {
  const [{ initializeApp }, { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken }, { getAI, getGenerativeModel, GoogleAIBackend }] =
    await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js"),
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js")
    ]);

  const app = initializeApp(firebaseConfig);

  if (!appCheck) {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(chaveRecaptcha),
      isTokenAutoRefreshEnabled: true
    });
  }

  try {
    // Força a obtenção/validação do token antes de chamar o backend de IA
    await getToken(appCheck, true);
    console.log("App Check validado com sucesso!");
  } catch (erro) {
    console.error("Falha na validação do App Check:", erro);
    throw erro;
  }

  const ai = getAI(app, { backend: new GoogleAIBackend() });

  const modelo = getGenerativeModel(ai, {
    model: "gemini-3.8-flash",
    systemInstruction: `
Você é a Lumina Assistente, da loja Lumina Presentes.
Seja simpática, educada e acolhedora.
Responda em português do Brasil.
Ajude a escolher perfumes, cosméticos e presentes.
Pergunte sobre preferências e orçamento.
Utilize respostas curtas e claras.
Não invente preços, produtos, promoções ou estoque.
Se não souber uma informação, diga isso.
Não solicite dados pessoais, senhas ou dados bancários.
Não afirme que realizou pedidos ou pagamentos.
`.trim(),
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 1024
    }
  });

  return modelo.startChat();
}

// Registra os eventos de fechar a janela e enviar mensagens no formulário
function configurarChat() {
  const janela = document.getElementById("lumina-chat");
  const fechar = document.getElementById("lumina-fechar");
  const formulario = document.getElementById("lumina-formulario");
  const campo = document.getElementById("lumina-pergunta");
  const enviar = document.getElementById("lumina-enviar");

  if (!janela || !fechar || !formulario || !campo || !enviar) {
    console.error("Um ou mais elementos obrigatórios do chat não foram encontrados.");
    return;
  }

  fechar.addEventListener("click", () => {
    janela.hidden = true;
    botao.setAttribute("aria-expanded", "false");
    botao.focus();
  });

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    const pergunta = campo.value.trim();
    if (!pergunta || enviar.disabled) return;

    adicionarMensagem(pergunta, "cliente");
    campo.value = "";
    enviar.disabled = true;
    campo.disabled = true;

    const balaoAssistente = adicionarMensagem("Digitando...", "assistente");

    try {
      if (!conversa) {
        conversa = await iniciarIA();
      }

      const resultado = await conversa.sendMessage(pergunta);
      const resposta = resultado?.response?.text?.();

      balaoAssistente.textContent = resposta || "Não consegui gerar uma resposta.";
    } catch (erro) {
      console.error("Erro na Lumina Assistente:", erro);
      balaoAssistente.textContent =
        "Desculpe! Não consegui responder agora. Tente novamente em alguns instantes.";
    } finally {
      enviar.disabled = false;
      campo.disabled = false;

      const mensagens = document.getElementById("lumina-mensagens");
      if (mensagens) {
        mensagens.scrollTop = mensagens.scrollHeight;
      }

      if (!janela.hidden) {
        campo.focus();
      }
    }
  });
}

// Cria um novo elemento de mensagem na lista e faz auto-scroll para o final
function adicionarMensagem(texto, tipo) {
  const mensagens = document.getElementById("lumina-mensagens");
  if (!mensagens) return null;

  const mensagem = document.createElement("div");
  mensagem.className = `lumina-mensagem ${tipo}`;
  mensagem.textContent = texto;
  mensagens.appendChild(mensagem);
  mensagens.scrollTop = mensagens.scrollHeight;

  return mensagem;
}
