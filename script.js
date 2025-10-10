// Konfigurasi MQTT
const MQTT_CONFIG = {
    broker: '141.11.160.14',
    port: 2020,
    protocol: 'ws',
    clientId: 'smartvillage_' + Math.random().toString(16).substring(2, 8),
    username: '', // Tambahkan jika diperlukan
    password: '', // Tambahkan jika diperlukan
    path: '/mqtt' // Coba path yang berbeda
};

// State aplikasi
let appState = {
    mqttClient: null,
    isConnected: false,
    connectionAttempts: 0,
    maxConnectionAttempts: 5,
    sensors: JSON.parse(localStorage.getItem('sensors')) || [],
    switches: JSON.parse(localStorage.getItem('switches')) || []
};

// DOM Elements
const loginPage = document.getElementById('loginPage');
const mainPage = document.getElementById('mainPage');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');
const mqttStatus = document.getElementById('mqttStatus');
const sensorContainer = document.getElementById('sensorContainer');
const switchContainer = document.getElementById('switchContainer');
const addSensorBtn = document.getElementById('addSensorBtn');
const addSwitchBtn = document.getElementById('addSwitchBtn');
const sensorModal = document.getElementById('sensorModal');
const switchModal = document.getElementById('switchModal');
const sensorForm = document.getElementById('sensorForm');
const switchForm = document.getElementById('switchForm');

// Icon mapping untuk sensor
const sensorIcons = {
    temperature: '🌡️',
    humidity: '💧',
    wind: '💨',
    'water-level': '🌊',
    'water-tank': '🚰'
};

// Event Listeners
document.addEventListener('DOMContentLoaded', initApp);

loginForm.addEventListener('submit', handleLogin);
logoutBtn.addEventListener('click', handleLogout);

addSensorBtn.addEventListener('click', () => showModal(sensorModal));
addSwitchBtn.addEventListener('click', () => showModal(switchModal));

sensorForm.addEventListener('submit', handleAddSensor);
switchForm.addEventListener('submit', handleAddSwitch);

// Fungsi inisialisasi aplikasi
function initApp() {
    // Cek apakah user sudah login
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true';
    
    if (isLoggedIn) {
        showMainPage();
        connectToMQTT();
    } else {
        showLoginPage();
    }
    
    // Render sensor dan switch yang sudah ada
    renderSensors();
    renderSwitches();
    
    // Setup modal close events
    setupModalCloseEvents();
}

// Fungsi untuk menampilkan halaman login
function showLoginPage() {
    loginPage.classList.add('active');
    mainPage.classList.remove('active');
}

// Fungsi untuk menampilkan halaman utama
function showMainPage() {
    loginPage.classList.remove('active');
    mainPage.classList.add('active');
}

// Fungsi untuk menangani login
function handleLogin(e) {
    e.preventDefault();
    
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    // Validasi login
    if (username === 'admin' && password === 'adminGMM2025') {
        localStorage.setItem('isLoggedIn', 'true');
        loginError.textContent = '';
        showMainPage();
        connectToMQTT();
    } else {
        loginError.textContent = 'Username atau password salah!';
    }
}

// Fungsi untuk menangani logout
function handleLogout() {
    localStorage.setItem('isLoggedIn', 'false');
    
    // Disconnect dari MQTT
    if (appState.mqttClient && appState.isConnected) {
        appState.mqttClient.end();
    }
    
    showLoginPage();
}

// Fungsi untuk koneksi ke MQTT
function connectToMQTT() {
    try {
        // Reset status terlebih dahulu
        appState.isConnected = false;
        updateMQTTStatus(false);
        
        const mqttOptions = {
            clientId: MQTT_CONFIG.clientId,
            protocol: MQTT_CONFIG.protocol,
            port: MQTT_CONFIG.port,
            keepalive: 60,
            reconnectPeriod: 5000, // Percepat reconnect
            connectTimeout: 10 * 1000, // Timeout lebih pendek
            clean: true,
            resubscribe: true
        };

        // Tambahkan credentials jika ada
        if (MQTT_CONFIG.username) {
            mqttOptions.username = MQTT_CONFIG.username;
            mqttOptions.password = MQTT_CONFIG.password;
        }

        // Tambahkan path jika diperlukan
        if (MQTT_CONFIG.path) {
            mqttOptions.path = MQTT_CONFIG.path;
        }

        console.log('Attempting MQTT connection to:', `ws://${MQTT_CONFIG.broker}:${MQTT_CONFIG.port}${MQTT_CONFIG.path || ''}`);
        
        appState.mqttClient = mqtt.connect(`ws://${MQTT_CONFIG.broker}:${MQTT_CONFIG.port}${MQTT_CONFIG.path}`, mqttOptions);
        
        appState.mqttClient.on('connect', () => {
            console.log('✅ Successfully connected to MQTT broker');
            appState.isConnected = true;
            appState.connectionAttempts = 0;
            updateMQTTStatus(true);
            
            // Subscribe ke semua topic
            subscribeToAllTopics();
            
            // Tampilkan notifikasi sukses
            showNotification('MQTT Connected Successfully', 'success');
        });
        // Fungsi untuk menampilkan notifikasi
function showNotification(message, type = 'info') {
    // Hapus notifikasi sebelumnya
    const existingNotification = document.getElementById('mqtt-notification');
    if (existingNotification) {
        existingNotification.remove();
    }
    
    const notification = document.createElement('div');
    notification.id = 'mqtt-notification';
    notification.className = `notification ${type}`;
    notification.innerHTML = `
        <span>${message}</span>
        <button onclick="this.parentElement.remove()">×</button>
    `;
    
    document.body.appendChild(notification);
    
    // Auto remove setelah 5 detik
    setTimeout(() => {
        if (notification.parentElement) {
            notification.remove();
        }
    }, 5000);
}

// Tambahkan event listener untuk test connection (debug)
document.addEventListener('DOMContentLoaded', function() {
    // Tambahkan tombol test connection untuk debugging
    const headerControls = document.querySelector('.header-controls');
    if (headerControls) {
        const testBtn = document.createElement('button');
        testBtn.textContent = 'Test Connection';
        testBtn.className = 'test-btn';
        testBtn.onclick = testMQTTConnection;
        headerControls.appendChild(testBtn);
    }
});
        appState.mqttClient.on('error', (error) => {
            console.error('❌ MQTT Connection Error:', error);
            appState.isConnected = false;
            updateMQTTStatus(false);
            
            // Coba reconnect setelah delay
            appState.connectionAttempts++;
            if (appState.connectionAttempts < appState.maxConnectionAttempts) {
                setTimeout(() => {
                    console.log(`Retrying connection (attempt ${appState.connectionAttempts + 1})...`);
                    connectToMQTT();
                }, 3000);
            } else {
                showNotification('Failed to connect to MQTT broker after multiple attempts', 'error');
            }
        });
        
        appState.mqttClient.on('close', () => {
            console.log('🔌 MQTT connection closed');
            appState.isConnected = false;
            updateMQTTStatus(false);
        });
        
        appState.mqttClient.on('offline', () => {
            console.log('📴 MQTT client offline');
            appState.isConnected = false;
            updateMQTTStatus(false);
        });
        
        appState.mqttClient.on('reconnect', () => {
            console.log('🔄 Attempting to reconnect to MQTT...');
            updateMQTTStatus(false);
        });
        
        appState.mqttClient.on('message', (topic, message) => {
            console.log(`📨 Received message on ${topic}: ${message.toString()}`);
            handleMQTTMessage(topic, message.toString());
        });
        
    } catch (error) {
        console.error('💥 Failed to initialize MQTT connection:', error);
        updateMQTTStatus(false);
        showNotification('MQTT Connection Failed: ' + error.message, 'error');
    }
}

// Fungsi untuk test koneksi manual
function testMQTTConnection() {
    console.log('🧪 Testing MQTT connection...');
    
    // Test dengan publish message test
    if (appState.mqttClient && appState.isConnected) {
        const testTopic = 'smartvillage/test';
        const testMessage = 'Hello from SMARTVILLAGE ' + new Date().toISOString();
        
        appState.mqttClient.publish(testTopic, testMessage, (err) => {
            if (err) {
                console.error('❌ Test publish failed:', err);
                showNotification('Test publish failed', 'error');
            } else {
                console.log('✅ Test publish successful');
                showNotification('Test publish successful', 'success');
            }
        });
    } else {
        showNotification('MQTT not connected', 'error');
    }
}

// Fungsi untuk subscribe ke semua topic
function subscribeToAllTopics() {
    // Subscribe ke topic sensor
    appState.sensors.forEach(sensor => {
        appState.mqttClient.subscribe(sensor.topic, (err) => {
            if (err) {
                console.error(`Failed to subscribe to ${sensor.topic}:`, err);
            } else {
                console.log(`Subscribed to ${sensor.topic}`);
            }
        });
    });
    
    // Subscribe ke topic indikator switch
    appState.switches.forEach(sw => {
        if (sw.indicatorTopic) {
            appState.mqttClient.subscribe(sw.indicatorTopic, (err) => {
                if (err) {
                    console.error(`Failed to subscribe to ${sw.indicatorTopic}:`, err);
                } else {
                    console.log(`Subscribed to ${sw.indicatorTopic}`);
                }
            });
        }
    });
}

// Fungsi untuk menangani pesan MQTT
function handleMQTTMessage(topic, message) {
    console.log(`Received message on ${topic}: ${message}`);
    
    // Update nilai sensor
    appState.sensors.forEach((sensor, index) => {
        if (sensor.topic === topic) {
            updateSensorValue(index, message);
        }
    });
    
    // Update status indikator switch
    appState.switches.forEach((sw, index) => {
        if (sw.indicatorTopic === topic) {
            updateSwitchIndicator(index, message);
        }
    });
}

// Fungsi untuk update status koneksi MQTT
function updateMQTTStatus(isConnected) {
    const statusDot = mqttStatus.querySelector('.status-dot');
    const statusText = mqttStatus.querySelector('.status-text');
    
    if (isConnected) {
        statusDot.classList.add('online');
        statusText.textContent = 'MQTT Online';
    } else {
        statusDot.classList.remove('online');
        statusText.textContent = 'MQTT Offline';
    }
}

// Fungsi untuk render sensor
function renderSensors() {
    sensorContainer.innerHTML = '';
    
    if (appState.sensors.length === 0) {
        sensorContainer.innerHTML = '<p class="no-data">Tidak ada sensor yang ditambahkan</p>';
        return;
    }
    
    appState.sensors.forEach((sensor, index) => {
        const sensorCard = createSensorCard(sensor, index);
        sensorContainer.appendChild(sensorCard);
    });
}

// Fungsi untuk membuat card sensor
function createSensorCard(sensor, index) {
    const card = document.createElement('div');
    card.className = 'sensor-card';
    card.innerHTML = `
        <div class="sensor-icon">${sensorIcons[sensor.icon] || '📊'}</div>
        <div class="sensor-name">${sensor.name}</div>
        <div class="sensor-value">${sensor.value || '--'}</div>
        <div class="sensor-unit">${getUnitForSensor(sensor.icon)}</div>
        <button class="delete-btn" data-index="${index}">Hapus</button>
    `;
    
    // Event listener untuk tombol hapus
    card.querySelector('.delete-btn').addEventListener('click', () => {
        deleteSensor(index);
    });
    
    return card;
}

// Fungsi untuk mendapatkan unit berdasarkan jenis sensor
function getUnitForSensor(iconType) {
    const units = {
        temperature: '°C',
        humidity: '%',
        wind: 'km/h',
        'water-level': 'cm',
        'water-tank': 'L'
    };
    
    return units[iconType] || '';
}

// Fungsi untuk update nilai sensor
function updateSensorValue(index, value) {
    appState.sensors[index].value = value;
    
    // Update UI
    const sensorCard = sensorContainer.children[index];
    if (sensorCard) {
        const valueElement = sensorCard.querySelector('.sensor-value');
        valueElement.textContent = value;
    }
    
    // Simpan ke localStorage
    saveSensorsToStorage();
}

// Fungsi untuk render switch
function renderSwitches() {
    switchContainer.innerHTML = '';
    
    if (appState.switches.length === 0) {
        switchContainer.innerHTML = '<p class="no-data">Tidak ada saklar yang ditambahkan</p>';
        return;
    }
    
    appState.switches.forEach((sw, index) => {
        const switchCard = createSwitchCard(sw, index);
        switchContainer.appendChild(switchCard);
    });
}

// Fungsi untuk membuat card switch
function createSwitchCard(sw, index) {
    const card = document.createElement('div');
    card.className = 'switch-card';
    card.innerHTML = `
        <div class="switch-icon">💡</div>
        <div class="switch-name">${sw.name}</div>
        <div class="switch-control">
            <label class="switch">
                <input type="checkbox" ${sw.isOn ? 'checked' : ''}>
                <span class="slider"></span>
            </label>
            ${sw.indicatorTopic ? `<div class="indicator ${sw.indicatorState === 'on' ? 'on' : ''}"></div>` : ''}
        </div>
        <button class="delete-btn" data-index="${index}">Hapus</button>
    `;
    
    // Event listener untuk toggle switch
    const toggle = card.querySelector('input[type="checkbox"]');
    toggle.addEventListener('change', () => {
        toggleSwitch(index, toggle.checked);
    });
    
    // Event listener untuk tombol hapus
    card.querySelector('.delete-btn').addEventListener('click', () => {
        deleteSwitch(index);
    });
    
    return card;
}

// Fungsi untuk toggle switch
function toggleSwitch(index, isOn) {
    const sw = appState.switches[index];
    const payload = isOn ? sw.onPayload : sw.offPayload;
    
    // Kirim perintah ke MQTT
    if (appState.mqttClient && appState.isConnected) {
        appState.mqttClient.publish(sw.topic, payload);
        console.log(`Published to ${sw.topic}: ${payload}`);
    }
    
    // Update state
    appState.switches[index].isOn = isOn;
    
    // Simpan ke localStorage
    saveSwitchesToStorage();
}

// Fungsi untuk update indikator switch
function updateSwitchIndicator(index, message) {
    const sw = appState.switches[index];
    
    if (sw.indicatorOn === message) {
        appState.switches[index].indicatorState = 'on';
    } else if (sw.indicatorOff === message) {
        appState.switches[index].indicatorState = 'off';
    }
    
    // Update UI
    const switchCard = switchContainer.children[index];
    if (switchCard && sw.indicatorTopic) {
        const indicator = switchCard.querySelector('.indicator');
        if (indicator) {
            indicator.classList.toggle('on', appState.switches[index].indicatorState === 'on');
        }
    }
    
    // Simpan ke localStorage
    saveSwitchesToStorage();
}

// Fungsi untuk menangani penambahan sensor
function handleAddSensor(e) {
    e.preventDefault();
    
    const name = document.getElementById('sensorName').value;
    const topic = document.getElementById('sensorTopic').value;
    const icon = document.getElementById('sensorIcon').value;
    
    const newSensor = {
        id: Date.now().toString(),
        name,
        topic,
        icon,
        value: null
    };
    
    appState.sensors.push(newSensor);
    saveSensorsToStorage();
    renderSensors();
    
    // Subscribe ke topic baru jika MQTT terhubung
    if (appState.mqttClient && appState.isConnected) {
        appState.mqttClient.subscribe(topic, (err) => {
            if (err) {
                console.error(`Failed to subscribe to ${topic}:`, err);
            } else {
                console.log(`Subscribed to ${topic}`);
            }
        });
    }
    
    hideModal(sensorModal);
    sensorForm.reset();
}

// Fungsi untuk menangani penambahan switch
function handleAddSwitch(e) {
    e.preventDefault();
    
    const name = document.getElementById('switchName').value;
    const topic = document.getElementById('switchTopic').value;
    const onPayload = document.getElementById('onPayload').value;
    const offPayload = document.getElementById('offPayload').value;
    const indicatorTopic = document.getElementById('indicatorTopic').value || null;
    const indicatorOn = document.getElementById('indicatorOn').value || null;
    const indicatorOff = document.getElementById('indicatorOff').value || null;
    
    const newSwitch = {
        id: Date.now().toString(),
        name,
        topic,
        onPayload,
        offPayload,
        indicatorTopic,
        indicatorOn,
        indicatorOff,
        isOn: false,
        indicatorState: 'off'
    };
    
    appState.switches.push(newSwitch);
    saveSwitchesToStorage();
    renderSwitches();
    
    // Subscribe ke topic indikator baru jika MQTT terhubung
    if (appState.mqttClient && appState.isConnected && indicatorTopic) {
        appState.mqttClient.subscribe(indicatorTopic, (err) => {
            if (err) {
                console.error(`Failed to subscribe to ${indicatorTopic}:`, err);
            } else {
                console.log(`Subscribed to ${indicatorTopic}`);
            }
        });
    }
    
    hideModal(switchModal);
    switchForm.reset();
}

// Fungsi untuk menghapus sensor
function deleteSensor(index) {
    if (confirm('Apakah Anda yakin ingin menghapus sensor ini?')) {
        appState.sensors.splice(index, 1);
        saveSensorsToStorage();
        renderSensors();
    }
}

// Fungsi untuk menghapus switch
function deleteSwitch(index) {
    if (confirm('Apakah Anda yakin ingin menghapus saklar ini?')) {
        appState.switches.splice(index, 1);
        saveSwitchesToStorage();
        renderSwitches();
    }
}

// Fungsi untuk menyimpan sensor ke localStorage
function saveSensorsToStorage() {
    localStorage.setItem('sensors', JSON.stringify(appState.sensors));
}

// Fungsi untuk menyimpan switch ke localStorage
function saveSwitchesToStorage() {
    localStorage.setItem('switches', JSON.stringify(appState.switches));
}

// Modal Functions
function setupModalCloseEvents() {
    // Close modal dengan tombol X
    document.querySelectorAll('.close').forEach(closeBtn => {
        closeBtn.addEventListener('click', () => {
            hideModal(sensorModal);
            hideModal(switchModal);
        });
    });
    
    // Close modal dengan tombol batal
    document.querySelectorAll('.cancel-btn').forEach(cancelBtn => {
        cancelBtn.addEventListener('click', () => {
            hideModal(sensorModal);
            hideModal(switchModal);
        });
    });
    
    // Close modal dengan klik di luar
    window.addEventListener('click', (e) => {
        if (e.target === sensorModal) {
            hideModal(sensorModal);
        }
        if (e.target === switchModal) {
            hideModal(switchModal);
        }
    });
}

function showModal(modal) {
    modal.classList.add('active');
}

function hideModal(modal) {
    modal.classList.remove('active');
}