const { ipcRenderer } = require('electron');

const gamepadDisplay = document.getElementById('gamepad');
const toolbar = document.getElementById('toolbar');
const lockBtn = document.getElementById('lock-btn');
const appContainer = document.getElementById('app-container');
const editBtn = document.getElementById('edit-btn');
const editorToolbar = document.getElementById('editor-toolbar');

let isLocked = false;
const baseWidth = 600;
const baseHeight = 400;

// Editor State
let isEditMode = false;
const MAX_PROFILES = 5;
let profiles = [];
let currentProfileId = null;

const defaultProfile = {
    id: 'default',
    name: 'Default',
    layout: 'xbox',
    showLabels: true,
    style: 'custom',
    theme: {
        base: '#000000',
        active: '#00ff00',
        text: '#ffffff'
    }
};

// --- Editor UI Elements ---
const profileSelect = document.getElementById('profile-select');
const addProfileBtn = document.getElementById('add-profile-btn');
const deleteProfileBtn = document.getElementById('delete-profile-btn');
const renameProfileBtn = document.getElementById('rename-profile-btn');
const renameInput = document.getElementById('rename-input');
const layoutToggleBtn = document.getElementById('layout-toggle-btn');
const showLabelsCheckbox = document.getElementById('show-labels-checkbox');
const styleSelect = document.getElementById('style-select');
const baseColorPicker = document.getElementById('base-color-picker');
const activeColorPicker = document.getElementById('active-color-picker');
const textColorPicker = document.getElementById('text-color-picker'); // Defined here!
const closeEditorBtn = document.getElementById('close-editor-btn');

// --- Initialization ---
loadProfiles();
handleResize();
updateLockState();

// --- Event Listeners ---

// Edit Mode
editBtn.addEventListener('click', () => toggleEditMode(true));
closeEditorBtn.addEventListener('click', () => toggleEditMode(false));

// Profile Actions
addProfileBtn.addEventListener('click', () => {
    if (profiles.length >= MAX_PROFILES) {
        alert("Maximum 5 profiles reached.");
        return;
    }
    const name = `Profile ${profiles.length + 1}`;
    createProfile(name);
});

deleteProfileBtn.addEventListener('click', () => {
    if (profiles.length <= 1) {
        alert("Cannot delete the last profile.");
        return;
    }
    if (confirm("Delete this profile?")) {
        deleteProfile(currentProfileId);
    }
});

// Rename Inline Logic
if (renameProfileBtn && renameInput) {
    renameProfileBtn.addEventListener('click', () => {
        const p = getProfile(currentProfileId);
        if (!p) return;

        profileSelect.style.display = 'none';
        renameInput.style.display = 'inline-block';
        renameInput.value = p.name;
        renameInput.focus();
    });

    const saveRename = () => {
        if (renameInput.style.display === 'none') return;

        const p = getProfile(currentProfileId);
        const newName = renameInput.value.trim();

        if (newName) {
            p.name = newName;
            saveProfiles();
        }

        renameInput.style.display = 'none';
        profileSelect.style.display = 'inline-block';
        renderProfileSelect();
    };

    renameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') saveRename();
    });

    renameInput.addEventListener('blur', () => {
        setTimeout(saveRename, 100);
    });
}

profileSelect.addEventListener('change', (e) => {
    switchProfile(e.target.value);
});

layoutToggleBtn.addEventListener('click', () => {
    const p = getProfile(currentProfileId);
    p.layout = p.layout === 'xbox' ? 'ps' : 'xbox';
    layoutToggleBtn.innerText = p.layout === 'xbox' ? 'Xbox' : 'PlayStation';
    saveProfiles();
    applyLayout(p.layout);
});

if (showLabelsCheckbox) {
    showLabelsCheckbox.addEventListener('change', (e) => {
        const p = getProfile(currentProfileId);
        p.showLabels = e.target.checked;
        saveProfiles();
        applyShowLabels(p.showLabels);
    });
}

// Style Preset
if (styleSelect) {
    styleSelect.addEventListener('change', (e) => {
        const p = getProfile(currentProfileId);
        p.style = e.target.value;
        saveProfiles();
        applyStyle(p.style);

        // Auto-switch layout logic
        if (p.style === 'ps-classic' && p.layout !== 'ps') {
            p.layout = 'ps';
            layoutToggleBtn.innerText = 'PlayStation';
            applyLayout('ps');
        }
        if (p.style === 'xbox-classic' && p.layout !== 'xbox') {
            p.layout = 'xbox';
            layoutToggleBtn.innerText = 'Xbox';
            applyLayout('xbox');
        }
    });
}

// Color Pickers
baseColorPicker.addEventListener('input', (e) => {
    const p = getProfile(currentProfileId);
    p.theme.base = e.target.value;
    updateCSSVars(p.theme);
});
baseColorPicker.addEventListener('change', saveProfiles);

activeColorPicker.addEventListener('input', (e) => {
    const p = getProfile(currentProfileId);
    p.theme.active = e.target.value;
    updateCSSVars(p.theme);
});
activeColorPicker.addEventListener('change', saveProfiles);

if (textColorPicker) {
    textColorPicker.addEventListener('input', (e) => {
        const p = getProfile(currentProfileId);
        p.theme.text = e.target.value;
        updateCSSVars(p.theme);
    });
    textColorPicker.addEventListener('change', saveProfiles);
}

// Lock Button
lockBtn.addEventListener('click', () => {
    isLocked = !isLocked;
    updateLockState();
});

// Resize Handle
const resizeHandle = document.getElementById('resize-handle');
let isResizing = false;

resizeHandle.addEventListener('mousedown', (e) => {
    isResizing = true;
    resizeHandle.setPointerCapture(e.pointerId);
});

window.addEventListener('mouseup', () => {
    isResizing = false;
});

window.addEventListener('mousemove', (e) => {
    if (isResizing) {
        if (e.movementX !== 0 || e.movementY !== 0) {
            ipcRenderer.send('resize-window', { deltaX: e.movementX, deltaY: e.movementY });
        }
    }
});

window.addEventListener('resize', handleResize);

// Mouse Forwarding
window.addEventListener('mousemove', (event) => {
    if (isLocked) {
        const elem = document.elementFromPoint(event.clientX, event.clientY);
        if (elem && (elem === toolbar || toolbar.contains(elem))) {
            ipcRenderer.send('set-ignore-mouse-events', false);
        } else {
            ipcRenderer.send('set-ignore-mouse-events', true, { forward: true });
        }
    }
});

ipcRenderer.on('toggle-lock', () => {
    isLocked = !isLocked;
    updateLockState();
});

// --- Functions ---
function toggleEditMode(active) {
    isEditMode = active;
    editorToolbar.style.display = active ? 'flex' : 'none';
    toolbar.style.display = active ? 'none' : 'flex';

    if (active) {
        document.body.classList.add('editing');
    } else {
        document.body.classList.remove('editing');
        toolbar.style.display = 'flex';
        saveProfiles();
    }
}

function updateLockState() {
    if (isLocked) {
        lockBtn.innerText = "🔓";
        lockBtn.classList.add('locked');
        toolbar.classList.add('locked');
        editBtn.style.display = 'none';
        ipcRenderer.send('set-ignore-mouse-events', true, { forward: true });
        document.body.style.background = 'transparent';
        if (isEditMode) toggleEditMode(false);
    } else {
        lockBtn.innerText = "🔒 Lock";
        lockBtn.classList.remove('locked');
        toolbar.classList.remove('locked');
        editBtn.style.display = 'block';
        ipcRenderer.send('set-ignore-mouse-events', false);
    }
}

function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const scaleX = w / baseWidth;
    const scaleY = h / baseHeight;
    const scale = Math.min(scaleX, scaleY) * 0.9;
    gamepadDisplay.style.transform = `scale(${scale})`;
}

// Profile Logic
function loadProfiles() {
    const stored = localStorage.getItem('gamepad_profiles');
    if (stored) {
        profiles = JSON.parse(stored);
        profiles.forEach(p => {
            if (p.showLabels === undefined) p.showLabels = true;
            if (p.style === undefined) p.style = 'custom';
        });
    } else {
        profiles = [JSON.parse(JSON.stringify(defaultProfile))];
        profiles[0].style = 'custom';
    }

    const storedId = localStorage.getItem('current_profile_id');
    if (storedId && getProfile(storedId)) {
        currentProfileId = storedId;
    } else {
        currentProfileId = profiles[0].id;
    }

    if (!currentProfileId) currentProfileId = profiles[0].id;
    renderProfileSelect();
    applyProfile(currentProfileId);
}

function saveProfiles() {
    if (!profiles || profiles.length === 0) return;
    localStorage.setItem('gamepad_profiles', JSON.stringify(profiles));
    localStorage.setItem('current_profile_id', currentProfileId);
}

function createProfile(name) {
    if (!profiles) profiles = [];
    const newProfile = {
        id: 'p_' + Date.now(),
        name: name,
        layout: 'xbox',
        theme: { base: '#000000', active: '#00ff00', text: '#ffffff' },
        showLabels: true,
        style: 'custom'
    };
    profiles.push(newProfile);
    currentProfileId = newProfile.id;
    saveProfiles();
    renderProfileSelect();
    applyProfile(currentProfileId);
}

function deleteProfile(id) {
    profiles = profiles.filter(p => p.id !== id);
    if (!getProfile(currentProfileId)) {
        currentProfileId = profiles[0].id;
    }
    saveProfiles();
    renderProfileSelect();
    applyProfile(currentProfileId);
}

function switchProfile(id) {
    currentProfileId = id;
    saveProfiles();
    applyProfile(id);
}

function getProfile(id) {
    return profiles.find(p => p.id === id);
}

function applyProfile(id) {
    const p = getProfile(id);
    if (!p) return;

    profileSelect.style.display = 'inline-block';
    if (renameInput) renameInput.style.display = 'none';

    profileSelect.value = id;
    layoutToggleBtn.innerText = p.layout === 'xbox' ? 'Xbox' : 'PlayStation';
    baseColorPicker.value = p.theme.base;
    activeColorPicker.value = p.theme.active;
    if (textColorPicker) textColorPicker.value = p.theme.text || '#ffffff';
    if (showLabelsCheckbox) showLabelsCheckbox.checked = p.showLabels;
    if (styleSelect) styleSelect.value = p.style || 'custom';

    applyLayout(p.layout);
    updateCSSVars(p.theme);
    applyShowLabels(p.showLabels);
    applyStyle(p.style || 'custom');
}

function applyStyle(style) {
    const themes = ['theme-xbox-classic', 'theme-ps-classic', 'theme-rgb'];
    gamepadDisplay.classList.remove(...themes);
    if (style !== 'custom') {
        gamepadDisplay.classList.add('theme-' + style);
    }
}

function applyLayout(type) {
    if (type === 'ps') {
        gamepadDisplay.classList.add('layout-ps');
        gamepadDisplay.classList.remove('layout-xbox');
    } else {
        gamepadDisplay.classList.add('layout-xbox');
        gamepadDisplay.classList.remove('layout-ps');
    }

    const yBtn = document.querySelector('.y-btn');
    const bBtn = document.querySelector('.b-btn');
    const aBtn = document.querySelector('.a-btn');
    const xBtn = document.querySelector('.x-btn');

    if (type === 'ps') {
        if (yBtn) yBtn.innerText = '△';
        if (bBtn) bBtn.innerText = '◯';
        if (aBtn) aBtn.innerText = '✕';
        if (xBtn) xBtn.innerText = '□';
    } else {
        if (yBtn) yBtn.innerText = 'Y';
        if (bBtn) bBtn.innerText = 'B';
        if (aBtn) aBtn.innerText = 'A';
        if (xBtn) xBtn.innerText = 'X';
    }
}

function applyShowLabels(show) {
    if (show) {
        gamepadDisplay.classList.remove('hide-labels');
    } else {
        gamepadDisplay.classList.add('hide-labels');
    }
}

function updateCSSVars(theme) {
    document.documentElement.style.setProperty('--btn-base', theme.base + '80');
    document.documentElement.style.setProperty('--btn-active', theme.active);
    document.documentElement.style.setProperty('--btn-active-shadow', theme.active);
    const textColor = theme.text || '#ffffff';
    document.documentElement.style.setProperty('--btn-text', textColor);
}

function renderProfileSelect() {
    profileSelect.innerHTML = '';
    profiles.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.innerText = p.name;
        profileSelect.appendChild(opt);
    });
    profileSelect.value = currentProfileId;
}

// --- Gamepad Polling (IPC) ---
// --- Gamepad Polling (IPC) ---
// Cache DOM elements to avoid querySelector in the render loop
const ui = {
    statusDiv: document.getElementById('debug-status'),
    faceUp: document.querySelector('.face.up'),
    faceDown: document.querySelector('.face.down'),
    faceLeft: document.querySelector('.face.left'),
    faceRight: document.querySelector('.face.right'),
    start: document.querySelector('.start'),
    back: document.querySelector('.back'),
    lStick: document.querySelector('.left-stick'),
    rStick: document.querySelector('.right-stick'),
    lb: document.querySelector('.lb'),
    rb: document.querySelector('.rb'),
    a: document.querySelector('.a-btn'),
    b: document.querySelector('.b-btn'),
    x: document.querySelector('.x-btn'),
    y: document.querySelector('.y-btn'),
    lt: document.querySelector('.trigger.lt'), 
    rt: document.querySelector('.trigger.rt'),
    lStickNub: document.querySelector('.left-stick .stick-nub'),
    rStickNub: document.querySelector('.right-stick .stick-nub')
};

ipcRenderer.on('gamepad-data', (event, data) => {
    if (data.connected === false) {
        if (ui.statusDiv) {
            ui.statusDiv.style.display = 'block';
            ui.statusDiv.innerText = "Disconnected";
        }
        return;
    }
    if (ui.statusDiv) ui.statusDiv.style.display = 'none';

    const btns = data.buttons;
    const isPressed = (mask) => (btns & mask) !== 0;

    const set = (el, active) => {
        if (el) active ? el.classList.add('pressed') : el.classList.remove('pressed');
    };

    set(ui.faceUp, isPressed(0x0001));
    set(ui.faceDown, isPressed(0x0002));
    set(ui.faceLeft, isPressed(0x0004));
    set(ui.faceRight, isPressed(0x0008));
    set(ui.start, isPressed(0x0010));
    set(ui.back, isPressed(0x0020));
    set(ui.lStick, isPressed(0x0040));
    set(ui.rStick, isPressed(0x0080));
    set(ui.lb, isPressed(0x0100));
    set(ui.rb, isPressed(0x0200));
    set(ui.a, isPressed(0x1000));
    set(ui.b, isPressed(0x2000));
    set(ui.x, isPressed(0x4000));
    set(ui.y, isPressed(0x8000));

    // Triggers
    set(ui.lt, data.lt > 0.1);
    set(ui.rt, data.rt > 0.1);

    // Sticks
    if (ui.lStickNub) {
        ui.lStickNub.style.transform = `translate(calc(-50% + ${data.lx * 20}px), calc(-50% + ${-data.ly * 20}px))`;
    }
    if (ui.rStickNub) {
        ui.rStickNub.style.transform = `translate(calc(-50% + ${data.rx * 20}px), calc(-50% + ${-data.ry * 20}px))`;
    }
});
