const { app, BrowserWindow, ipcMain, globalShortcut } = require('electron')
const path = require('path')
const { spawn } = require('child_process')

// Force background updates (still good to have)
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

let win;
let gamepadProcess;

function createWindow() {
    win = new BrowserWindow({
        width: 600,
        height: 400,
        minWidth: 300,
        minHeight: 200,
        transparent: true,
        frame: false,
        alwaysOnTop: true,
        hasShadow: false,
        resizable: false,
        webPreferences: {
            preload: path.join(__dirname, 'renderer.js'),
            nodeIntegration: true,
            contextIsolation: false,
            backgroundThrottling: false,
        }
    })

    win.loadFile('index.html')

    win.setIgnoreMouseEvents(false)

    ipcMain.on('set-ignore-mouse-events', (event, ignore, options) => {
        const win = BrowserWindow.fromWebContents(event.sender)
        win.setIgnoreMouseEvents(ignore, options)
    })

    ipcMain.on('resize-window', (event, { deltaX, deltaY }) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        const { width, height } = win.getBounds();
        const newWidth = Math.max(300, width + deltaX);
        const newHeight = Math.max(200, height + deltaY);
        win.setBounds({ width: newWidth, height: newHeight });
    });

    // Start Native Poller
    startGamepadPoller();
}

function startGamepadPoller() {
    if (gamepadProcess) return;

    let pollerPath;
    if (app.isPackaged) {
        // In production (built), it's in resources/GamepadPoller.exe
        pollerPath = path.join(process.resourcesPath, 'GamepadPoller.exe');
    } else {
        // In dev, it's in the same folder
        pollerPath = path.join(__dirname, 'GamepadPoller.exe');
    }

    console.log("Starting poller:", pollerPath);

    gamepadProcess = spawn(pollerPath, []);

    gamepadProcess.stdout.on('data', (data) => {
        if (!win) return;
        // Data might come in chunks, split by newline
        const lines = data.toString().split('\n');
        for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed) {
                try {
                    const json = JSON.parse(trimmed);
                    win.webContents.send('gamepad-data', json);
                } catch (e) {
                    // console.error("Parse error:", e);
                }
            }
        }
    });

    gamepadProcess.stderr.on('data', (data) => {
        console.error(`Poller error: ${data}`);
    });

    gamepadProcess.on('close', (code) => {
        console.log(`Poller exited with code ${code}`);
        gamepadProcess = null;
    });
}

app.whenReady().then(() => {
    createWindow()

    globalShortcut.register('CommandOrControl+Shift+L', () => {
        if (win) {
            win.webContents.send('toggle-lock')
        }
    })

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow()
        }
    })
})

app.on('window-all-closed', () => {
    if (gamepadProcess) {
        gamepadProcess.kill();
    }
    if (process.platform !== 'darwin') {
        app.quit()
    }
})

app.on('before-quit', () => {
    if (gamepadProcess) {
        gamepadProcess.kill();
    }
});
