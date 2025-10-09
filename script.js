// Global variables
let mqttClient = null;
let isConnected = false;
let isUsingSimulatedData = false;
let reconnectInterval = null;

// MQTT Configuration
const brokerUrl = 'ws://141.11.160.14:8083/mqtt';

// Default topics
const temperatureTopic = 'sensors/temperature';
const humidityTopic = 'sensors/humidity';
const waterLevelTopic = 'sensors/waterlevel';

// Arrays to store dynamic sensors and switches
let sensors = [];
let switches = [];

// Simple password verification
function verifyPassword(inputPassword, storedPassword) {
    return inputPassword === storedPassword;
}

// Store correct password
const correctPassword = 'adminGMM2025';

// DOM Content Loaded
document.addEventListener('DOMContentLoaded', function() {
    // Check if we're on login page or main page
    if (document.getElementById('loginForm')) {
        initializeLoginPage();
    } else {
        initializeMainPage();
    }
});

// Login Page Functions
async function initializeLoginPage() {
    const loginForm = document.getElementById('loginForm');
    const loginMessage = document.getElementById('loginMessage');
    const loginBtn = loginForm.querySelector('.login-btn');
    
    loginForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        
        // Show loading state
        loginBtn.classList.add('btn-loading');
        
        // Simulate network delay
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        try {
            // Check credentials
            if (username === 'admin' && verifyPassword(password, correctPassword)) {
                // Store login state with timestamp
                localStorage.setItem('isLoggedIn', 'true');
                localStorage.setItem('loginTime', Date.now().toString());
                localStorage.setItem('sessionToken', btoa(Date.now().toString() + '|' + username));
                
                // Redirect to main page
                window.location.href = 'index.html';
            } else {
                loginMessage.textContent = 'Username atau password salah!';
                loginMessage.className = 'message error';
                
                // Clear password field
                document.getElementById('password').value = '';
            }
        } catch (error) {
            console.error('Login error:', error);
            loginMessage.textContent = 'Terjadi kesalahan saat login. Silakan coba lagi.';
            loginMessage.className = 'message error';
        } finally {
            // Hide loading state
            loginBtn.classList.remove('btn-loading');
        }
    });
    
    // Clear any existing login if accessing login page directly
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('loginTime');
    localStorage.removeItem('sessionToken');
}

// Main Page Functions
function initializeMainPage() {
    // Check if user is logged in with session validation
    if (!validateSession()) {
        window.location.href = 'login.html';
        return;
    }
    
    // Initialize MQTT
    initMQTT();
    
    // Load saved sensors and switches
    loadSavedData();
    
    // Event Listeners
    document.getElementById('logoutBtn').addEventListener('click', logout);
    document.getElementById('addSensorBtn').addEventListener('click', openSensorModal);
    document.getElementById('addSwitchBtn').addEventListener('click', openSwitchModal);
    
    // Modal event listeners
    setupModalEvents();
    
    // Update empty states
    updateEmptyStates();
}

// Session validation
function validateSession() {
    const isLoggedIn = localStorage.getItem('isLoggedIn');
    const loginTime = localStorage.getItem('loginTime');
    const sessionToken = localStorage.getItem('sessionToken');
    
    if (isLoggedIn !== 'true' || !loginTime || !sessionToken) {
        return false;
    }
    
    // Check if session is expired (1 hour)
    const currentTime = Date.now();
    const sessionDuration = 60 * 60 * 1000; // 1 hour
    
    if (currentTime - parseInt(loginTime) > sessionDuration) {
        // Session expired
        logout();
        return false;
    }
    
    // Validate session token
    try {
        const decoded = atob(sessionToken).split('|');
        if (decoded.length !== 2 || decoded[1] !== 'admin') {
            return false;
        }
    } catch (error) {
        return false;
    }
    
    return true;
}

// MQTT Functions
function initMQTT() {
    if (isConnected) {
        console.log('Already connected to MQTT broker');
        return;
    }
    
    updateConnectionStatus('Menghubungkan ke broker MQTT...', false);
    
    try {
        // Create MQTT client
        const clientId = 'webClient_' + Math.random().toString(16).substr(2, 8);
        
        mqttClient = mqtt.connect(brokerUrl, {
            clientId: clientId,
            clean: true,
            connectTimeout: 4000,
            reconnectPeriod: 0 // We'll handle reconnection manually
        });
        
        // Event handlers
        mqttClient.on('connect', function () {
            console.log('Connected to MQTT broker');
            isConnected = true;
            isUsingSimulatedData = false;
            updateConnectionStatus('Terhubung ke IoT Network', true);
            
            // Subscribe to default topics
            mqttClient.subscribe(temperatureTopic, function (err) {
                if (!err) {
                    console.log('Subscribed to temperature topic');
                }
            });
            
            mqttClient.subscribe(humidityTopic, function (err) {
                if (!err) {
                    console.log('Subscribed to humidity topic');
                }
            });
            
            mqttClient.subscribe(waterLevelTopic, function (err) {
                if (!err) {
                    console.log('Subscribed to water level topic');
                }
            });
            
            // Subscribe to dynamic sensor topics
            sensors.forEach(sensor => {
                mqttClient.subscribe(sensor.topic, function (err) {
                    if (!err) {
                        console.log(`Subscribed to ${sensor.topic}`);
                    }
                });
            });
            
            // Subscribe to switch status topics
            switches.forEach(switchObj => {
                if (switchObj.statusTopic) {
                    mqttClient.subscribe(switchObj.statusTopic, function (err) {
                        if (!err) {
                            console.log(`Subscribed to status topic: ${switchObj.statusTopic}`);
                        }
                    });
                }
            });
            
            // Clear any existing reconnect interval
            if (reconnectInterval) {
                clearInterval(reconnectInterval);
                reconnectInterval = null;
            }
        });
        
        mqttClient.on('message', function (topic, message) {
            // message is Buffer
            const messageStr = message.toString();
            console.log(`Received message on ${topic}: ${messageStr}`);
            
            let valueElement;
            switch(topic) {
                case temperatureTopic:
                    valueElement = document.getElementById("temperature");
                    if (valueElement) {
                        const value = parseFloat(messageStr);
                        valueElement.textContent = value.toFixed(1);
                        animateValue(valueElement);
                    }
                    break;
                case humidityTopic:
                    valueElement = document.getElementById("humidity");
                    if (valueElement) {
                        const value = parseFloat(messageStr);
                        valueElement.textContent = value.toFixed(1);
                        animateValue(valueElement);
                    }
                    break;
                case waterLevelTopic:
                    valueElement = document.getElementById("water-level");
                    if (valueElement) {
                        const value = parseFloat(messageStr);
                        valueElement.textContent = value.toFixed(1);
                        animateValue(valueElement);
                    }
                    break;
                default:
                    // Check if this is a dynamic sensor
                    const sensor = sensors.find(s => s.topic === topic);
                    if (sensor) {
                        valueElement = document.getElementById(`sensor-${sensor.id}`);
                        if (valueElement) {
                            const value = parseFloat(messageStr);
                            valueElement.textContent = value.toFixed(1);
                            animateValue(valueElement);
                        }
                    }
                    
                    // Check if this is a switch status topic
                    const switchObj = switches.find(s => s.statusTopic === topic);
                    if (switchObj) {
                        updateSwitchStatus(switchObj.id, messageStr);
                    }
            }
        });
        
        mqttClient.on('error', function (error) {
            console.error('MQTT connection error:', error);
            updateConnectionStatus('Error koneksi MQTT', false);
            
            if (!isUsingSimulatedData && !reconnectInterval) {
                // Try to reconnect every 5 seconds
                reconnectInterval = setInterval(initMQTT, 5000);
            }
        });
        
        mqttClient.on('close', function () {
            console.log('MQTT connection closed');
            isConnected = false;
            updateConnectionStatus('Koneksi terputus', false);
            
            if (!isUsingSimulatedData && !reconnectInterval) {
                // Try to reconnect every 5 seconds
                reconnectInterval = setInterval(initMQTT, 5000);
            }
        });
        
    } catch (error) {
        console.error('Error initializing MQTT:', error);
        updateConnectionStatus('Error inisialisasi MQTT', false);
        
        if (!isUsingSimulatedData && !reconnectInterval) {
            // Try to reconnect every 5 seconds
            reconnectInterval = setInterval(initMQTT, 5000);
        }
    }
}

// Disconnect MQTT
function disconnectMQTT() {
    if (mqttClient && isConnected) {
        mqttClient.end();
        mqttClient = null;
        isConnected = false;
    }
    
    if (reconnectInterval) {
        clearInterval(reconnectInterval);
        reconnectInterval = null;
    }
    
    updateConnectionStatus('Terputus dari broker', false);
}

// Update connection status
function updateConnectionStatus(message, isConnected) {
    const statusText = document.getElementById('statusText');
    const statusIndicator = document.getElementById('statusIndicator');
    
    if (statusText && statusIndicator) {
        statusText.textContent = message;
        
        if (isConnected) {
            statusIndicator.className = 'status-indicator status-online';
        } else if (message.includes('Menghubungkan')) {
            statusIndicator.className = 'status-indicator status-connecting';
        } else {
            statusIndicator.className = 'status-indicator status-offline';
        }
    }
}

// Animate value when updated
function animateValue(element) {
    element.classList.add('updated');
    setTimeout(() => {
        element.classList.remove('updated');
    }, 1000);
}

// Modal Functions
function setupModalEvents() {
    // Sensor modal
    const sensorModal = document.getElementById('sensorModal');
    const sensorForm = document.getElementById('sensorForm');
    const sensorCloseBtn = sensorModal.querySelector('.close-btn');
    const sensorCancelBtn = sensorModal.querySelector('.cancel-btn');
    
    sensorCloseBtn.addEventListener('click', closeSensorModal);
    sensorCancelBtn.addEventListener('click', closeSensorModal);
    
    sensorForm.addEventListener('submit', function(e) {
        e.preventDefault();
        addNewSensor();
    });
    
    // Switch modal
    const switchModal = document.getElementById('switchModal');
    const switchForm = document.getElementById('switchForm');
    const switchCloseBtn = switchModal.querySelector('.close-btn');
    const switchCancelBtn = switchModal.querySelector('.cancel-btn');
    
    switchCloseBtn.addEventListener('click', closeSwitchModal);
    switchCancelBtn.addEventListener('click', closeSwitchModal);
    
    switchForm.addEventListener('submit', function(e) {
        e.preventDefault();
        addNewSwitch();
    });
    
    // Close modal when clicking outside
    window.addEventListener('click', function(e) {
        if (e.target === sensorModal) {
            closeSensorModal();
        }
        if (e.target === switchModal) {
            closeSwitchModal();
        }
    });
}

function openSensorModal() {
    document.getElementById('sensorModal').style.display = 'block';
}

function closeSensorModal() {
    document.getElementById('sensorModal').style.display = 'none';
    document.getElementById('sensorForm').reset();
}

function openSwitchModal() {
    document.getElementById('switchModal').style.display = 'block';
}

function closeSwitchModal() {
    document.getElementById('switchModal').style.display = 'none';
    document.getElementById('switchForm').reset();
}

// Sensor Functions
function addNewSensor() {
    const name = document.getElementById('sensorName').value;
    const topic = document.getElementById('sensorTopic').value;
    const icon = document.getElementById('sensorIcon').value;
    
    const sensor = {
        id: Date.now().toString(),
        name: name,
        topic: topic,
        icon: icon
    };
    
    sensors.push(sensor);
    saveData();
    renderSensor(sensor);
    
    // Subscribe to the new topic
    if (isConnected && mqttClient) {
        mqttClient.subscribe(topic, function (err) {
            if (!err) {
                console.log(`Subscribed to new sensor topic: ${topic}`);
            }
        });
    }
    
    // Close modal and reset form
    closeSensorModal();
    updateEmptyStates();
}

function renderSensor(sensor) {
    const sensorContainer = document.getElementById('sensorContainer');
    
    const sensorCard = document.createElement('div');
    sensorCard.className = 'sensor-card';
    sensorCard.id = `sensor-card-${sensor.id}`;
    
    const iconMap = {
        temperature: '🌡️',
        humidity: '💧',
        wind: '💨',
        water: '🌊',
        torn: '🛢️'
    };
    
    const unitMap = {
        temperature: '°C',
        humidity: '%',
        wind: 'km/h',
        water: 'cm',
        torn: 'cm'
    };
    
    sensorCard.innerHTML = `
        <div class="card-header">
            <div class="card-title">${sensor.name}</div>
            <button class="delete-btn" data-id="${sensor.id}">×</button>
        </div>
        <div class="sensor-content">
            <div class="sensor-icon">${iconMap[sensor.icon] || '📊'}</div>
            <div class="sensor-value" id="sensor-${sensor.id}">--</div>
            <div class="sensor-unit">${unitMap[sensor.icon] || ''}</div>
            
        </div>
    `;
    //<div class="sensor-topic">${sensor.topic}</div>


    sensorContainer.appendChild(sensorCard);
    
    // Add event listener for delete button
    sensorCard.querySelector('.delete-btn').addEventListener('click', function() {
        deleteSensor(sensor.id);
    });
}

function deleteSensor(sensorId) {
    // Remove from array
    sensors = sensors.filter(sensor => sensor.id !== sensorId);
    
    // Remove from DOM
    const sensorCard = document.getElementById(`sensor-card-${sensorId}`);
    if (sensorCard) {
        sensorCard.remove();
    }
    
    // Unsubscribe from topic if connected
    const sensor = sensors.find(s => s.id === sensorId);
    if (sensor && isConnected && mqttClient) {
        mqttClient.unsubscribe(sensor.topic);
    }
    
    saveData();
    updateEmptyStates();
}

// Switch Functions
function addNewSwitch() {
    const name = document.getElementById('switchName').value;
    const topic = document.getElementById('switchTopic').value;
    const statusTopic = document.getElementById('statusTopic').value;
    const onPayload = document.getElementById('onPayload').value;
    const offPayload = document.getElementById('offPayload').value;
    
    const switchObj = {
        id: Date.now().toString(),
        name: name,
        topic: topic,
        statusTopic: statusTopic,
        onPayload: onPayload,
        offPayload: offPayload,
        state: false
    };
    
    switches.push(switchObj);
    saveData();
    renderSwitch(switchObj);
    
    // Subscribe to status topic
    if (isConnected && mqttClient && statusTopic) {
        mqttClient.subscribe(statusTopic, function (err) {
            if (!err) {
                console.log(`Subscribed to status topic: ${statusTopic}`);
            }
        });
    }
    
    // Close modal and reset form
    closeSwitchModal();
    updateEmptyStates();
}

function renderSwitch(switchObj) {
    const switchContainer = document.getElementById('switchContainer');
    
    const switchCard = document.createElement('div');
    switchCard.className = 'switch-card';
    switchCard.id = `switch-card-${switchObj.id}`;
    
    switchCard.innerHTML = `
        <div class="card-header">
            <div class="card-title">${switchObj.name}</div>
            <button class="delete-btn" data-id="${switchObj.id}">×</button>
        </div>
        <div class="switch-content">
            <div class="lamp-indicator ${switchObj.state ? 'lamp-on' : 'lamp-off'}" id="lamp-${switchObj.id}"></div>
            <div class="switch-control">
                <span class="switch-label">OFF</span>
                <label class="toggle-switch">
                    <input type="checkbox" id="toggle-${switchObj.id}" ${switchObj.state ? 'checked' : ''}>
                    <span class="toggle-slider"></span>
                </label>
                <span class="switch-label">ON</span>
            </div>
            <div class="switch-status">Status: ${switchObj.state ? 'ON' : 'OFF'}</div>
            
        </div>
    `;
    // <div class="sensor-topic">Kontrol: ${switchObj.topic}</div>
    //        ${switchObj.statusTopic ? `<div class="sensor-topic">Status: ${switchObj.statusTopic}</div>` : ''}


    switchContainer.appendChild(switchCard);
    
    // Set initial state
    const toggle = document.getElementById(`toggle-${switchObj.id}`);
    if (toggle) {
        // Add event listener for toggle
        toggle.addEventListener('change', function() {
            toggleSwitch(switchObj.id, this.checked);
        });
    }
    
    // Add event listener for delete button
    switchCard.querySelector('.delete-btn').addEventListener('click', function() {
        deleteSwitch(switchObj.id);
    });
}

function toggleSwitch(switchId, state) {
    const switchObj = switches.find(s => s.id === switchId);
    if (!switchObj) return;
    
    switchObj.state = state;
    
    // Update UI
    updateSwitchUI(switchId, state);
    
    // Publish MQTT message
    if (isConnected && mqttClient) {
        const payload = state ? switchObj.onPayload : switchObj.offPayload;
        mqttClient.publish(switchObj.topic, payload);
        console.log(`Published to ${switchObj.topic}: ${payload}`);
    }
    
    saveData();
}

function updateSwitchUI(switchId, state) {
    const lamp = document.getElementById(`lamp-${switchId}`);
    const status = document.querySelector(`#switch-card-${switchId} .switch-status`);
    const toggle = document.getElementById(`toggle-${switchId}`);
    
    if (lamp) {
        lamp.className = `lamp-indicator ${state ? 'lamp-on' : 'lamp-off'}`;
    }
    
    if (status) {
        status.textContent = `Status: ${state ? 'ON' : 'OFF'}`;
    }
    
    if (toggle) {
        toggle.checked = state;
    }
}

function updateSwitchStatus(switchId, status) {
    const switchObj = switches.find(s => s.id === switchId);
    if (!switchObj) return;
    
    const isOn = status === switchObj.onPayload;
    switchObj.state = isOn;
    updateSwitchUI(switchId, isOn);
    saveData();
}

function deleteSwitch(switchId) {
    // Remove from array
    switches = switches.filter(switchObj => switchObj.id !== switchId);
    
    // Remove from DOM
    const switchCard = document.getElementById(`switch-card-${switchId}`);
    if (switchCard) {
        switchCard.remove();
    }
    
    saveData();
    updateEmptyStates();
}

// Update empty states visibility
function updateEmptyStates() {
    const sensorEmptyState = document.getElementById('sensorEmptyState');
    const switchEmptyState = document.getElementById('switchEmptyState');
    
    if (sensorEmptyState) {
        sensorEmptyState.style.display = sensors.length === 0 ? 'block' : 'none';
    }
    
    if (switchEmptyState) {
        switchEmptyState.style.display = switches.length === 0 ? 'block' : 'none';
    }
}

// Data Persistence
function saveData() {
    localStorage.setItem('smarthomeSensors', JSON.stringify(sensors));
    localStorage.setItem('smarthomeSwitches', JSON.stringify(switches));
}

function loadSavedData() {
    const savedSensors = localStorage.getItem('smarthomeSensors');
    const savedSwitches = localStorage.getItem('smarthomeSwitches');
    
    if (savedSensors) {
        sensors = JSON.parse(savedSensors);
        sensors.forEach(sensor => renderSensor(sensor));
    }
    
    if (savedSwitches) {
        switches = JSON.parse(savedSwitches);
        switches.forEach(switchObj => renderSwitch(switchObj));
    }
    
    updateEmptyStates();
}

// Logout Function
function logout() {
    // Disconnect MQTT
    disconnectMQTT();
    
    // Clear all session data
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('loginTime');
    localStorage.removeItem('sessionToken');
    localStorage.removeItem('smarthomeSensors');
    localStorage.removeItem('smarthomeSwitches');
    
    // Redirect to login page
    window.location.href = 'login.html';
}

// Handle page unload
window.addEventListener('beforeunload', function() {
    disconnectMQTT();
});

// Auto logout after session expires
setInterval(function() {
    if (!validateSession()) {
        logout();
    }
}, 60000); // Check every minute

// Prevent going back to dashboard after logout
window.addEventListener('pageshow', function(event) {
    if (event.persisted || (window.performance && window.performance.navigation.type === 2)) {
        if (!validateSession()) {
            window.location.href = 'login.html';
        }
    }
});