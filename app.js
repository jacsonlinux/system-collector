const si= require('systeminformation');

const net= require('net');

const client = new net.Socket();

const toInt = (value, fallback) => {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : fallback;
};

const TCP_HOST = process.env.TCP_HOST || '10.14.0.24';
const TCP_PORT = toInt(process.env.TCP_PORT, 11111);
const DYNAMIC_INTERVAL_MS = toInt(process.env.DYNAMIC_INTERVAL_MS, 5000);
const RECONNECT_DELAY_MS = toInt(process.env.RECONNECT_DELAY_MS, 5000);

let reconnectTimer = null;
let dynamicTimer = null;
let rejectedByServer = false;
let clientUuid = null;

const getDataSystem = async ()=> {
    console.log('Getting static system data...');
    try {
        let data = await si.getStaticData();
        data.type = 'static';
        if (data.system && typeof data.system.uuid === 'string' && data.system.uuid.trim()) {
            clientUuid = data.system.uuid.toUpperCase();
            data.system.uuid = clientUuid;
        }
        return data;
    } catch (error) {
        console.error(error);
    }
};

const getDataSystemDynamic = async () => {
    console.log('Getting dynamic system data...');
    try {
        let data = await si.getDynamicData();
        data.type = 'dynamic';
        if (clientUuid) {
            data.system = { ...(data.system || {}), uuid: clientUuid };
        }
        return data;
    } catch (error) {
        console.error(error);
    }
};

const scheduleReconnect = () => {
    if (rejectedByServer || reconnectTimer) {
        return;
    }

    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        console.log('Reconnecting...');
        client.removeAllListeners();
        connect();
    }, RECONNECT_DELAY_MS);
};

const stopDynamicLoop = () => {
    if (!dynamicTimer) {
        return;
    }

    clearInterval(dynamicTimer);
    dynamicTimer = null;
};

const sendDynamicData = async () => {
    if (!client.writable || client.destroyed) {
        return;
    }

    const data = await getDataSystemDynamic();
    if (!data) {
        return;
    }

    client.write(`${JSON.stringify(data)}\n`, 'utf8', () => {
        console.log('System dynamic data sent.');
    });
};

const startDynamicLoop = () => {
    if (dynamicTimer || rejectedByServer) {
        return;
    }

    dynamicTimer = setInterval(() => {
        sendDynamicData().catch(error => console.error(error));
    }, DYNAMIC_INTERVAL_MS);
};

const connect = () => {

    console.log('Connecting...');

    client.connect(TCP_PORT, TCP_HOST, () => {

        client.setKeepAlive(true, 10000);

        console.log('Connection established with the server.');

        getDataSystem()
            .then(res => {
                if (!res) {
                    console.error('Unable to collect static system data. Closing connection.');
                    client.end();
                    return;
                }

                client.write(`${JSON.stringify(res)}\n`, 'utf8', () => {
                    console.log('System static data sent.');
                    sendDynamicData().catch(error => console.error(error));
                    startDynamicLoop();
                });
            })
            .catch(error => console.error(error));
    });

    client.on('data', chunk => {
        const msg = chunk.toString().trim();
        console.log(msg);

        if (msg === 'REJECTED') {
            rejectedByServer = true;
            stopDynamicLoop();
            console.log('Connection rejected by the server. Stopping reconnect attempts.');
            client.end();
            client.destroy();
        }
    });

    client.on("close", () => {
        console.log("Connection closed");
        stopDynamicLoop();

        if (!rejectedByServer) {
            scheduleReconnect();
        }
    });

    client.on("error", (err) => {
        console.log(err);
        stopDynamicLoop();

        if (!rejectedByServer) {
            scheduleReconnect();
        }
    });
};

connect();
