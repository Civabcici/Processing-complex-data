const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const session = require('express-session');

const app = express();
const PORT = 3000;
const DATA_FILE = './users.json';

// Настройка Multer для загрузки файлов
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync('uploads/')) {
      fs.mkdirSync('uploads/');
    }
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + file.originalname;
    cb(null, uniqueName);
  }
});
const upload = multer({ storage: storage });

// Middleware
app.use(express.static('public'));
app.use(express.json());
app.use('/uploads', express.static('uploads'));
app.use(session({
  secret: 'your-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));

// Middleware для проверки аутентификации
function requireAuth(req, res, next) {
  if (req.session.user) {
    next();
  } else {
    res.status(401).json({ message: 'Требуется авторизация' });
  }
}

// Middleware для проверки роли админа
function requireAdmin(req, res, next) {
  if (req.session.user && req.session.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ message: 'Требуются права администратора' });
  }
}

// Вспомогательные функции для работы с пользователями
function readUsers() {
  if (!fs.existsSync(DATA_FILE)) {
    // Создаем тестовых пользователей если файла нет (без хэширования)
    const defaultUsers = [
      {
        id: '1',
        login: 'admin',
        password: 'admin123', // Пароль без хэширования
        name: 'Главный Администратор',
        photo: null,
        role: 'admin'
      },
      {
        id: '2',
        login: 'ivanov',
        password: 'user123', // Пароль без хэширования
        name: 'Иван Иванов',
        photo: null,
        role: 'user'
      }
    ];
    writeUsers(defaultUsers);
    return defaultUsers;
  }
  const data = fs.readFileSync(DATA_FILE);
  return JSON.parse(data);
}

function writeUsers(users) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(users, null, 2));
}

// ================== МАРШРУТЫ АУТЕНТИФИКАЦИИ ==================

// Вход в систему (исправлено - сравнение обычных паролей)
app.post('/api/login', async (req, res) => {
  const { login, password } = req.body;
  const users = readUsers();
  const user = users.find(u => u.login === login);

  if (!user || user.password !== password) { // Простое сравнение паролей
    return res.status(401).json({ message: 'Неверный логин или пароль' });
  }

  // Сохраняем пользователя в сессии (без пароля)
  req.session.user = {
    id: user.id,
    login: user.login,
    name: user.name,
    role: user.role,
    photo: user.photo
  };

  res.json({ 
    message: 'Вход выполнен успешно',
    user: req.session.user 
  });
});

// Регистрация нового пользователя
app.post('/api/register', upload.single('photo'), async (req, res) => {
  const { login, password, name } = req.body;
  const users = readUsers();

  if (users.find(u => u.login === login)) {
    return res.status(400).json({ message: 'Пользователь с таким логином уже существует' });
  }

  const newUser = {
    id: Date.now().toString(),
    login,
    password: password, // Пароль без хэширования
    name,
    role: 'user', // Новые пользователи всегда user
    photo: req.file ? req.file.filename : null
  };

  users.push(newUser);
  writeUsers(users);
  
  // Автоматически входим после регистрации
  req.session.user = {
    id: newUser.id,
    login: newUser.login,
    name: newUser.name,
    role: newUser.role,
    photo: newUser.photo
  };

  res.status(201).json({ 
    message: 'Регистрация выполнена успешно',
    user: req.session.user 
  });
});

// Выход из системы
app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ message: 'Выход выполнен успешно' });
});

// Получить текущего пользователя
app.get('/api/current-user', (req, res) => {
  if (req.session.user) {
    res.json(req.session.user);
  } else {
    res.status(401).json({ message: 'Не авторизован' });
  }
});

// ================== МАРШРУТЫ ПОЛЬЗОВАТЕЛЕЙ ==================

// Получить список всех пользователей (разные данные в зависимости от роли)
app.get('/api/users', requireAuth, (req, res) => {
  const users = readUsers();
  
  if (req.session.user.role === 'admin') {
    // Админ видит всех пользователей без паролей
    const usersWithoutPasswords = users.map(user => ({
      id: user.id,
      login: user.login,
      name: user.name,
      photo: user.photo,
      role: user.role
    }));
    res.json(usersWithoutPasswords);
  } else {
    // Обычный пользователь видит только логины и имена
    const publicUsers = users.map(user => ({
      id: user.id,
      login: user.login,
      name: user.name,
    }));
    res.json(publicUsers);
  }
});

// Получить конкретного пользователя по ID
app.get('/api/users/:id', requireAuth, (req, res) => {
  const users = readUsers();
  const user = users.find(u => u.id === req.params.id);
  
  if (!user) {
    return res.status(404).json({ message: 'User not found' });
  }

  // Проверяем права доступа
  if (req.session.user.role !== 'admin' && req.session.user.id !== user.id) {
    return res.status(403).json({ message: 'Доступ запрещен' });
  }

  const { password, ...userWithoutPassword } = user;
  res.json(userWithoutPassword);
});

// Создать нового пользователя (только админ)
app.post('/api/users', requireAdmin, upload.single('photo'), async (req, res) => {
  const { login, password, name, role = 'user' } = req.body;
  const users = readUsers();

  if (users.find(u => u.login === login)) {
    return res.status(400).json({ message: 'Login already exists' });
  }

  const newUser = {
    id: Date.now().toString(),
    login,
    password: password, // Без хэширования
    name,
    role: role,
    photo: req.file ? req.file.filename : null
  };

  users.push(newUser);
  writeUsers(users);
  res.status(201).json({ message: 'User created successfully' });
});

// Обновить пользователя
app.put('/api/users/:id', requireAuth, upload.single('photo'), async (req, res) => {
  const { login, password, name } = req.body;
  const users = readUsers();
  const userIndex = users.findIndex(u => u.id === req.params.id);

  if (userIndex === -1) {
    return res.status(404).json({ message: 'User not found' });
  }

  // Проверяем права доступа
  if (req.session.user.role !== 'admin' && req.session.user.id !== req.params.id) {
    return res.status(403).json({ message: 'Можно редактировать только свой профиль' });
  }

  // Обычный пользователь не может менять роль
  let role = users[userIndex].role;
  if (req.session.user.role === 'admin' && req.body.role) {
    role = req.body.role;
  }

  if (login && login !== users[userIndex].login) {
    if (users.find(u => u.login === login)) {
      return res.status(400).json({ message: 'Login already exists' });
    }
    users[userIndex].login = login;
  }

  if (name) users[userIndex].name = name;
  users[userIndex].role = role;

  if (password) {
    users[userIndex].password = password; // Без хэширования
  }

  if (req.file) {
    users[userIndex].photo = req.file.filename;
  }

  writeUsers(users);
  
  // Обновляем данные в сессии если пользователь редактирует сам себя
  if (req.session.user.id === req.params.id) {
    req.session.user = {
      id: users[userIndex].id,
      login: users[userIndex].login,
      name: users[userIndex].name,
      role: users[userIndex].role,
      photo: users[userIndex].photo
    };
  }

  res.json({ message: 'User updated successfully' });
});

// Удалить пользователя (только админ)
app.delete('/api/users/:id', requireAdmin, (req, res) => {
  let users = readUsers();
  const userIndex = users.findIndex(u => u.id === req.params.id);

  if (userIndex === -1) {
    return res.status(404).json({ message: 'User not found' });
  }

  // Не позволяем удалить самого себя
  if (req.session.user.id === req.params.id) {
    return res.status(400).json({ message: 'Нельзя удалить свой аккаунт' });
  }

  users = users.filter(u => u.id !== req.params.id);
  writeUsers(users);
  res.json({ message: 'User deleted successfully' });
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  console.log('Тестовые пользователи:');
  console.log('Админ: login: admin, password: admin123');
  console.log('Пользователь: login: ivanov, password: user123');
});