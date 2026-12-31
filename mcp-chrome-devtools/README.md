# Chrome DevTools MCP для DSH

Локальный конфигурационный бандл DSH, подключающий официальный MCP-сервер [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) (`chrome-devtools-mcp@1.17.0`).

## Состав

- `cordis.patch.yml` — строка плагина `@deepseek-ai/dsh-mcp-client` с именем сервера `chrome-devtools`, stdio-запуском через `npx` и настройками.
- `locale/en.json`, `locale/ru.json` — название, описание и документ деталей для Plugin Manager.
- `docs/DETAIL.md`, `docs/DETAIL.en.md` — описание использования и ограничений.
- `icon.svg` — оригинальная иконка бандла.

## Параметры запуска

```
npx -y chrome-devtools-mcp@1.17.0 --headless=true --no-usage-statistics --no-performance-crux
```

- `--headless=true` — Chrome запускается без окна.
- `--no-usage-statistics` — отключена отправка статистики использования Google.
- `--no-performance-crux` — отключена отправка URL трасс в CrUX.
- `CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS=1` — отключена проверка обновлений MCP-сервера.
- `toolLoading: on-demand` — инструменты загружаются по требованию через `mcp__chrome-devtools__load_tools`.
- `startupTimeoutMs: 60000`, `toolCallTimeoutMs: 120000`, `failOnStartupError: true`.

## Установка и обновление

Бандл установлен в профиль `desktop` через Plugin Manager (`install_bundle` с путём к этой папке). Название пакета — `@local/chrome-devtools-mcp`.

Чтобы обновить MCP-сервер, измените версию в `cordis.patch.yml` (и при необходимости предварительно прогрейте кэш `npx -y chrome-devtools-mcp@<версия> --version`), затем переактивируйте плагин `mcp-chrome-devtools` в DSH или перезапустите DSH. Для автоматического выбора последней версии можно заменить `chrome-devtools-mcp@1.17.0` на `chrome-devtools-mcp@latest`.

Чтобы включить видимое окно Chrome, уберите `--headless=true`. Для временного чистого профиля добавьте `--isolated=true`.

## Использование

Инструменты доступны агенту как `mcp__chrome-devtools__<имя>`. При режиме `on-demand` сначала вызывается `mcp__chrome-devtools__load_tools` с нужными именами инструментов, после чего загруженные инструменты можно вызывать в этой же сессии.

MCP-сервер видит содержимое запущенного им браузера (DOM, консоль, сеть, куки) и может выполнять действия на страницах — не используйте его на страницах с секретами, которые не должны попасть в переписку.
