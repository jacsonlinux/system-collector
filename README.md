# System Collector

Agente de coleta de informações dos computadores dos laboratórios para o
servidor de monitoramento do GODZILLA.

## Configuração local

Copie `.env.example` para `.env` e ajuste o endereço do servidor de
monitoramento. O arquivo `.env` é local e não deve ser versionado.

```bash
npm install
node app.js
```

O agente envia informações estáticas e dinâmicas por TCP. Os valores de
configuração são definidos pelas variáveis `TCP_HOST`, `TCP_PORT`,
`DYNAMIC_INTERVAL_MS` e `RECONNECT_DELAY_MS`.
