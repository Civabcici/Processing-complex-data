let currentUser = null;
let currentEditingId = null;

// Проверяем авторизацию при загрузке страницы
document.addEventListener('DOMContentLoaded', checkAuth);

// АУТЕНТИФИКАЦИЯ
async function checkAuth() {
    try {
        const response = await fetch('/api/current-user');
        if (response.ok) {
            currentUser = await response.json();
            showApp();
        } else {
            showAuth();
        }
    } catch (error) {
        showAuth();
    }
}

function showAuth() {
    document.getElementById('authSection').style.display = 'block';
    document.getElementById('appSection').style.display = 'none';
    showLoginForm(); // Показываем форму входа по умолчанию
}

function showApp() {
    document.getElementById('authSection').style.display = 'none';
    document.getElementById('appSection').style.display = 'block';
    document.getElementById('userInfo').textContent = `${currentUser.name} (${currentUser.role})`;
    
    // Показываем админские контролы если пользователь админ
    if (currentUser.role === 'admin') {
        document.getElementById('adminControls').style.display = 'block';
        document.getElementById('photoHeader').style.display = 'table-cell';
        document.getElementById('roleHeader').style.display = 'table-cell';
        document.getElementById('actionsHeader').style.display = 'table-cell';
        document.getElementById('roleField').style.display = 'block';
    } else {
        document.getElementById('adminControls').style.display = 'none';
        document.getElementById('photoHeader').style.display = 'none';
        document.getElementById('roleHeader').style.display = 'none';
        document.getElementById('actionsHeader').style.display = 'none';
    }
    
    loadUsers();
}

// Показать форму регистрации
function showRegisterForm() {
    document.getElementById('loginForm').style.display = 'none';
    document.getElementById('registerForm').style.display = 'block';
    document.getElementById('loginError').style.display = 'none';
}

// Показать форму входа
function showLoginForm() {
    document.getElementById('registerForm').style.display = 'none';
    document.getElementById('loginForm').style.display = 'block';
    document.getElementById('registerError').style.display = 'none';
}

// Вход в систему
document.getElementById('loginForm').addEventListener('submit', async function(event) {
    event.preventDefault();
    
    const login = document.getElementById('login').value;
    const password = document.getElementById('password').value;
    
    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login, password })
        });
        
        if (response.ok) {
            const result = await response.json();
            currentUser = result.user;
            showApp();
        } else {
            const error = await response.json();
            document.getElementById('loginError').textContent = error.message;
            document.getElementById('loginError').style.display = 'block';
        }
    } catch (error) {
        console.error('Ошибка входа:', error);
        alert('Ошибка при входе в систему');
    }
});

// Регистрация нового пользователя
document.getElementById('registerForm').addEventListener('submit', async function(event) {
    event.preventDefault();
    
    const formData = new FormData();
    formData.append('login', document.getElementById('regLogin').value);
    formData.append('password', document.getElementById('regPassword').value);
    formData.append('name', document.getElementById('regName').value);
    
    const photoFile = document.getElementById('regPhoto').files[0];
    if (photoFile) {
        formData.append('photo', photoFile);
    }
    
    try {
        const response = await fetch('/api/register', {
            method: 'POST',
            body: formData
        });
        
        if (response.ok) {
            const result = await response.json();
            currentUser = result.user;
            showApp();
        } else {
            const error = await response.json();
            document.getElementById('registerError').textContent = error.message;
            document.getElementById('registerError').style.display = 'block';
        }
    } catch (error) {
        console.error('Ошибка регистрации:', error);
        alert('Ошибка при регистрации');
    }
});

// Предпросмотр фото при регистрации
document.getElementById('regPhoto').addEventListener('change', function(event) {
    handleImagePreview(event, 'regPhotoPreview');
});

// Выход из системы
async function logout() {
    try {
        await fetch('/api/logout', { method: 'POST' });
        currentUser = null;
        showAuth();
        document.getElementById('loginForm').reset();
        document.getElementById('registerForm').reset();
    } catch (error) {
        console.error('Ошибка выхода:', error);
    }
}

// РАБОТА С ПОЛЬЗОВАТЕЛЯМИ 
async function loadUsers() {
    try {
        const response = await fetch('/api/users');
        const users = await response.json();
        const tbody = document.querySelector('#usersTable tbody');
        tbody.innerHTML = '';

        users.forEach(user => {
            const row = tbody.insertRow();
            
            if (currentUser.role === 'admin') {
                // Админ видит полную таблицу с действиями
                row.innerHTML = `
                    <td>${user.id}</td>
                    <td>${user.login}</td>
                    <td>${user.name}</td>
                    <td>${user.photo ? `<img src="/uploads/${user.photo}" alt="Photo" style="max-width: 50px;">` : 'Нет'}</td>
                    <td>${user.role}</td>
                    <td>
                        <button onclick="editUser('${user.id}')">Редактировать</button>
                        <button onclick="deleteUser('${user.id}')" ${user.id === currentUser.id ? 'disabled' : ''}>Удалить</button>
                    </td>
                `;
            } else {
                // Обычный пользователь видит только публичные данные
                row.innerHTML = `
                    <td>${user.id}</td>
                    <td>${user.login}</td>
                    <td>${user.name}</td>
                    <td></td>
                    <td></td>
                    <td></td>
                `;
            }
        });
    } catch (error) {
        console.error('Ошибка загрузки пользователей:', error);
    }
}

// АДМИНСКИЕ ФУНКЦИИ
function openAddUserModal() {
    if (currentUser.role !== 'admin') return;
    
    currentEditingId = null;
    document.getElementById('modalTitle').textContent = 'Добавить пользователя';
    document.getElementById('userForm').reset();
    document.getElementById('photoPreview').style.display = 'none';
    document.getElementById('userModal').style.display = 'block';
}

function closeModal() {
    document.getElementById('userModal').style.display = 'none';
}

// Выбор картинки для админской формы
document.getElementById('userPhoto').addEventListener('change', function(event) {
    handleImagePreview(event, 'photoPreview');
});

// Удаление выбранного фото в админской форме
function clearPhoto() {
    document.getElementById('userPhoto').value = '';
    document.getElementById('photoPreview').style.display = 'none';
}

// Общая функция для предпросмотра изображений
function handleImagePreview(event, previewElementId) {
    const file = event.target.files[0];
    const preview = document.getElementById(previewElementId);
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            preview.src = e.target.result;
            preview.style.display = 'block';
        };
        reader.readAsDataURL(file);
    } else {
        preview.style.display = 'none';
    }
}

// Создание/редактирование пользователя (админ)
document.getElementById('userForm').addEventListener('submit', async function(event) {
    event.preventDefault();
    if (currentUser.role !== 'admin') return;

    const formData = new FormData();
    formData.append('login', document.getElementById('userLogin').value);
    formData.append('name', document.getElementById('userName').value);
    formData.append('role', document.getElementById('userRole').value);
    
    const password = document.getElementById('userPassword').value;
    if (password) {
        formData.append('password', password);
    }

    const photoFile = document.getElementById('userPhoto').files[0];
    if (photoFile) {
        formData.append('photo', photoFile);
    }

    const url = currentEditingId ? `/api/users/${currentEditingId}` : '/api/users';
    const method = currentEditingId ? 'PUT' : 'POST';

    try {
        const response = await fetch(url, {
            method: method,
            body: formData
        });

        if (response.ok) {
            closeModal();
            loadUsers();
        } else {
            const error = await response.json();
            alert(error.message);
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Произошла ошибка при сохранении.');
    }
});

// Редактирование пользователя (админ)
async function editUser(id) {
    if (currentUser.role !== 'admin') return;
    
    currentEditingId = id;
    const response = await fetch(`/api/users/${id}`);
    const user = await response.json();

    document.getElementById('modalTitle').textContent = 'Редактировать пользователя';
    document.getElementById('userId').value = user.id;
    document.getElementById('userLogin').value = user.login;
    document.getElementById('userName').value = user.name;
    document.getElementById('userRole').value = user.role;
    document.getElementById('userPassword').value = '';

    const preview = document.getElementById('photoPreview');
    if (user.photo) {
        preview.src = `/uploads/${user.photo}`;
        preview.style.display = 'block';
    } else {
        preview.style.display = 'none';
    }

    document.getElementById('userModal').style.display = 'block';
}

// Удаление пользователя (админ)
async function deleteUser(id) {
    if (currentUser.role !== 'admin') return;
    if (!confirm('Вы уверены, что хотите удалить этого пользователя?')) return;
    
    try {
        const response = await fetch(`/api/users/${id}`, { method: 'DELETE' });
        if (response.ok) {
            loadUsers();
        } else {
            const error = await response.json();
            alert(error.message);
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Произошла ошибка при удалении.');
    }
}

//ФУНКЦИИ ПРОФИЛЯ ПОЛЬЗОВАТЕЛЯ

function openProfile() {
    // Заполняем форму профиля данными текущего пользователя
    document.getElementById('profileLogin').value = currentUser.login;
    document.getElementById('profileName').value = currentUser.name;
    document.getElementById('profilePassword').value = '';

    const preview = document.getElementById('profilePhotoPreview');
    if (currentUser.photo) {
        preview.src = `/uploads/${currentUser.photo}`;
        preview.style.display = 'block';
    } else {
        preview.style.display = 'none';
    }

    document.getElementById('profileModal').style.display = 'block';
}

function closeProfileModal() {
    document.getElementById('profileModal').style.display = 'none';
}

// Выбор картинки для профиля
document.getElementById('profilePhoto').addEventListener('change', function(event) {
    handleImagePreview(event, 'profilePhotoPreview');
});

// Удаление фото в профиле
function clearProfilePhoto() {
    document.getElementById('profilePhoto').value = '';
    document.getElementById('profilePhotoPreview').style.display = 'none';
}

// Сохранение профиля
document.getElementById('profileForm').addEventListener('submit', async function(event) {
    event.preventDefault();

    const formData = new FormData();
    formData.append('login', document.getElementById('profileLogin').value);
    formData.append('name', document.getElementById('profileName').value);
    
    const password = document.getElementById('profilePassword').value;
    if (password) {
        formData.append('password', password);
    }

    const photoFile = document.getElementById('profilePhoto').files[0];
    if (photoFile) {
        formData.append('photo', photoFile);
    }

    try {
        const response = await fetch(`/api/users/${currentUser.id}`, {
            method: 'PUT',
            body: formData
        });

        if (response.ok) {
            // Обновляем данные текущего пользователя
            const userResponse = await fetch('/api/current-user');
            if (userResponse.ok) {
                currentUser = await userResponse.json();
                document.getElementById('userInfo').textContent = `${currentUser.name} (${currentUser.role})`;
            }
            closeProfileModal();
            loadUsers();
            alert('Профиль успешно обновлен');
        } else {
            const error = await response.json();
            alert(error.message);
        }
    } catch (error) {
        console.error('Ошибка:', error);
        alert('Произошла ошибка при сохранении профиля.');
    }
});