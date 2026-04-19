const STORAGE_KEY = 'nyplin_ai_db_v2';

const defaultAdmin = {
  id: crypto.randomUUID(),
  name: 'Central Admin',
  email: 'central.nyplin@gmail.com',
  password: 'Admin@123',
  role: 'admin'
};

const authView = document.getElementById('auth-view');
const appView = document.getElementById('app-view');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const messages = document.getElementById('messages');
const messageTemplate = document.getElementById('message-template');
const userInput = document.getElementById('user-input');
const chatForm = document.getElementById('chat-form');
const newChatButton = document.getElementById('new-chat');
const chatHistory = document.getElementById('chat-history');
const logoutButton = document.getElementById('logout');
const welcomeText = document.getElementById('welcome-text');

const adminPanel = document.getElementById('admin-panel');
const adminUserFilter = document.getElementById('admin-user-filter');
const adminChats = document.getElementById('admin-chats');
const adminUsers = document.getElementById('admin-users');

const db = loadDb();
let currentUser = null;

loginForm.addEventListener('submit', onLogin);
registerForm.addEventListener('submit', onRegister);
chatForm.addEventListener('submit', onChatSubmit);
newChatButton.addEventListener('click', onNewChat);
logoutButton.addEventListener('click', onLogout);
userInput.addEventListener('input', autoResize);
adminUserFilter.addEventListener('change', renderAdminChats);

function loadDb() {
  const fromStorage = localStorage.getItem(STORAGE_KEY);
  if (fromStorage) {
    const parsed = JSON.parse(fromStorage);
    if (!parsed.users.some((user) => user.email === defaultAdmin.email)) {
      parsed.users.push(defaultAdmin);
    }
    return parsed;
  }

  const initial = {
    users: [defaultAdmin],
    chats: {}
  };

  localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function saveDb() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function onLogin(event) {
  event.preventDefault();
  const email = document.getElementById('login-email').value.trim().toLowerCase();
  const password = document.getElementById('login-password').value;

  const user = db.users.find((entry) => entry.email.toLowerCase() === email && entry.password === password);

  if (!user) {
    alert('Credenciais inválidas.');
    return;
  }

  currentUser = user;
  authView.classList.add('hidden');
  appView.classList.remove('hidden');
  welcomeText.textContent = `Bem-vindo(a), ${user.name}. Use /imagem descrição para criar imagens.`;

  if (!db.chats[currentUser.id]) {
    db.chats[currentUser.id] = [];
  }

  renderOwnChat();
  renderHistory();
  renderAdmin();
  loginForm.reset();
}

function onRegister(event) {
  event.preventDefault();

  const name = document.getElementById('register-name').value.trim();
  const email = document.getElementById('register-email').value.trim().toLowerCase();
  const password = document.getElementById('register-password').value;

  if (db.users.some((user) => user.email.toLowerCase() === email)) {
    alert('Já existe utilizador com esse email.');
    return;
  }

  const newUser = {
    id: crypto.randomUUID(),
    name,
    email,
    password,
    role: 'user'
  };

  db.users.push(newUser);
  db.chats[newUser.id] = [];
  saveDb();
  registerForm.reset();
  alert('Conta criada com sucesso. Faça login.');
}

function onChatSubmit(event) {
  event.preventDefault();
  if (!currentUser) {
    return;
  }

  const prompt = userInput.value.trim();
  if (!prompt) {
    return;
  }

  const targetChat = db.chats[currentUser.id] || [];
  const userMessage = { role: 'user', content: prompt, timestamp: Date.now() };
  targetChat.push(userMessage);
  addMessage(userMessage);

  userInput.value = '';
  autoResize();

  const typingMessage = addMessage({ role: 'assistant', content: 'Pensando...', timestamp: Date.now() });

  setTimeout(() => {
    let assistantMessage;
    if (prompt.toLowerCase().startsWith('/imagem ')) {
      const imagePrompt = prompt.slice(8).trim();
      const imageDataUrl = generateAiImage(imagePrompt || 'Imagem IA');
      assistantMessage = {
        role: 'assistant',
        content: `Imagem gerada para: "${imagePrompt || 'Imagem IA'}"`,
        imageUrl: imageDataUrl,
        timestamp: Date.now()
      };
      typingMessage.remove();
      addMessage(assistantMessage);
    } else {
      assistantMessage = {
        role: 'assistant',
        content: generateResponse(prompt),
        timestamp: Date.now()
      };
      const bubble = typingMessage.querySelector('.bubble');
      bubble.textContent = assistantMessage.content;
    }

    targetChat.push(assistantMessage);
    db.chats[currentUser.id] = targetChat;
    saveDb();
    renderHistory();
    renderAdmin();
    messages.scrollTop = messages.scrollHeight;
  }, 600);
}

function onNewChat() {
  if (!currentUser) {
    return;
  }

  db.chats[currentUser.id] = [];
  saveDb();
  renderOwnChat();
  renderHistory();
  renderAdmin();
}

function onLogout() {
  currentUser = null;
  appView.classList.add('hidden');
  authView.classList.remove('hidden');
  messages.innerHTML = '';
}

function renderOwnChat() {
  messages.innerHTML = '';
  const ownChat = db.chats[currentUser.id] || [];

  if (ownChat.length === 0) {
    addMessage({
      role: 'assistant',
      content: 'Olá! Pergunte qualquer coisa ou use /imagem para criar imagens.',
      timestamp: Date.now()
    });
    return;
  }

  ownChat.forEach((message) => addMessage(message));
}

function renderHistory() {
  chatHistory.innerHTML = '';
  if (!currentUser) {
    return;
  }

  const ownChat = db.chats[currentUser.id] || [];
  if (ownChat.length === 0) {
    chatHistory.innerHTML = '<li>Sem mensagens ainda.</li>';
    return;
  }

  ownChat.slice().reverse().slice(0, 8).forEach((message) => {
    const item = document.createElement('li');
    item.textContent = `${message.role === 'user' ? 'Você' : 'AI'}: ${message.content.slice(0, 44)}`;
    chatHistory.appendChild(item);
  });
}

function renderAdmin() {
  if (!currentUser || currentUser.role !== 'admin') {
    adminPanel.classList.add('hidden');
    return;
  }

  adminPanel.classList.remove('hidden');

  const usersWithoutAdmin = db.users.filter((user) => user.id !== currentUser.id);
  adminUserFilter.innerHTML = usersWithoutAdmin
    .map((user) => `<option value="${user.id}">${user.name} (${user.email})</option>`)
    .join('');

  renderAdminChats();

  adminUsers.innerHTML = '';
  usersWithoutAdmin.forEach((user) => {
    const card = document.createElement('article');
    card.innerHTML = `
      <strong>${user.role.toUpperCase()}</strong>
      <input value="${escapeHtml(user.name)}" data-field="name" />
      <input value="${escapeHtml(user.email)}" data-field="email" />
      <input value="${escapeHtml(user.password)}" data-field="password" />
      <button data-action="save">Salvar alterações</button>
      <button class="danger" data-action="delete">Excluir usuário</button>
    `;

    card.addEventListener('click', (event) => {
      const action = event.target.dataset.action;
      if (!action) {
        return;
      }

      if (action === 'save') {
        const [nameInput, emailInput, passwordInput] = card.querySelectorAll('input');
        user.name = nameInput.value.trim();
        user.email = emailInput.value.trim().toLowerCase();
        user.password = passwordInput.value;
        saveDb();
        renderAdmin();
        alert('Usuário atualizado.');
      }

      if (action === 'delete') {
        db.users = db.users.filter((entry) => entry.id !== user.id);
        delete db.chats[user.id];
        saveDb();
        renderAdmin();
        alert('Usuário removido.');
      }
    });

    adminUsers.appendChild(card);
  });
}

function renderAdminChats() {
  if (!currentUser || currentUser.role !== 'admin') {
    return;
  }

  const selectedUserId = adminUserFilter.value;
  if (!selectedUserId) {
    adminChats.innerHTML = '<em>Sem outros usuários cadastrados.</em>';
    return;
  }

  const selectedUser = db.users.find((user) => user.id === selectedUserId);
  const selectedChat = db.chats[selectedUserId] || [];

  adminChats.innerHTML = `<strong>Chat de ${escapeHtml(selectedUser.name)}:</strong>`;

  if (selectedChat.length === 0) {
    adminChats.innerHTML += '<p><em>Sem mensagens.</em></p>';
    return;
  }

  selectedChat.slice(-10).forEach((message) => {
    const block = document.createElement('p');
    block.textContent = `${message.role === 'user' ? '👤' : '🤖'} ${message.content}`;
    adminChats.appendChild(block);
  });
}

function addMessage(message) {
  const fragment = messageTemplate.content.cloneNode(true);
  const root = fragment.querySelector('.message');
  const avatar = fragment.querySelector('.avatar');
  const bubble = fragment.querySelector('.bubble');

  root.classList.add(message.role);
  avatar.textContent = message.role === 'user' ? 'Você' : 'AI';
  bubble.textContent = message.content;

  if (message.imageUrl) {
    const image = document.createElement('img');
    image.src = message.imageUrl;
    image.alt = 'Imagem gerada por IA';
    image.className = 'generated-image';
    bubble.appendChild(image);
  }

  messages.appendChild(fragment);
  messages.scrollTop = messages.scrollHeight;
  return messages.lastElementChild;
}

function autoResize() {
  userInput.style.height = 'auto';
  userInput.style.height = `${Math.min(userInput.scrollHeight, 180)}px`;
}

function generateResponse(prompt) {
  const text = prompt.toLowerCase();

  if (text.includes('site')) {
    return 'Para um bom site de IA: hero claro, demonstração, benefícios, prova social e CTA de cadastro.';
  }

  if (text.includes('código') || text.includes('code')) {
    return 'Posso ajudar com JavaScript, Python, React e backend. Diga o objetivo e stack.';
  }

  return `Entendi: "${prompt}". Quer que eu transforme isso em plano de ação?`;
}

function generateAiImage(prompt) {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 460;
  const context = canvas.getContext('2d');

  const gradient = context.createLinearGradient(0, 0, 800, 460);
  gradient.addColorStop(0, '#0f172a');
  gradient.addColorStop(1, '#1d4ed8');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  for (let index = 0; index < 26; index += 1) {
    context.beginPath();
    context.fillStyle = `hsla(${(index * 31) % 360}, 90%, 65%, 0.2)`;
    context.arc(
      Math.random() * canvas.width,
      Math.random() * canvas.height,
      15 + Math.random() * 80,
      0,
      Math.PI * 2
    );
    context.fill();
  }

  context.fillStyle = '#e2e8f0';
  context.font = '700 34px Inter, sans-serif';
  context.fillText('NYPLIN AI IMAGE', 28, 62);

  context.font = '500 24px Inter, sans-serif';
  wrapText(context, `Prompt: ${prompt}`, 28, 118, 740, 34);

  context.font = '500 18px Inter, sans-serif';
  context.fillText(new Date().toLocaleString('pt-BR'), 28, 428);

  return canvas.toDataURL('image/png');
}

function wrapText(context, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';

  words.forEach((word) => {
    const testLine = `${line + word} `;
    const metrics = context.measureText(testLine);
    if (metrics.width > maxWidth && line.length > 0) {
      context.fillText(line, x, y);
      line = `${word} `;
      y += lineHeight;
    } else {
      line = testLine;
    }
  });

  context.fillText(line, x, y);
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
