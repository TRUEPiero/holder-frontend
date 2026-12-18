# Проверки Holder Frontend

Для ручного повтора после неопределённого результата укажите `NUXT_PUBLIC_LEDGER_KEY_DAYS` по подтверждённому сроку сервера. По умолчанию 0 запрещает повтор. На проверенном локальном API срок составил 7 дней. Клиент вычитает минуту запаса и не восстанавливает ключи из постоянного хранилища.

Используйте Node.js 22.16.0 и Bun 1.4.5. В CI задания test, build и typecheck независимы. В приватном репозитории для чтения соседнего проекта потребуется секрет GitHub Actions `HOLDER_BACKEND_READ_TOKEN` с правом чтения содержимого holder-backend. Не передавайте его в приложение. Для обязательного прохождения проверок настройте защиту ветки в GitHub.

Для проверки типов нужен соседний каталог `../holder-backend`. В отдельной чистой папке рядом с новым checkout фронтенда подготовьте только источник типов. Не переключайте рабочую копию с локальными изменениями.

```powershell
git clone https://github.com/TRUEPiero/holder-backend.git holder-backend
Set-Location holder-backend
git checkout --detach 8ab4f8d36a682e763ea9b191af414dc6505db644
bun install --frozen-lockfile
bun -e "process.exit(Bun.spawnSync(['bun','run','prisma:generate'],{env:{...process.env,DATABASE_URL:'postgresql://localhost:1/unused'},stdout:'inherit',stderr:'inherit'}).exitCode)"
Set-Location ../holder-frontend
bun install --frozen-lockfile
bun run test
bun run build
bun run typecheck
```

Генерация клиента работает без подключения к БД. Сервер, Telegram и Redis запускать для этих команд не требуется.

После подготовки Nuxt выполните `bun run api:types` для редактора. Команда `bun run typecheck` запускает эту генерацию автоматически. TypeScript читает исходники API с настройками holder-backend и выводит только декларации в `.nuxt/backend` фронтенда. При ошибке исходного проекта генерация прерывается. Eden импортирует только тип App из декларации. При обновлении контракта повторите генерацию. Версии Elysia и @nuxt/schema закреплены для совместимости с сервером и Nuxt соответственно.

T18 компилирует в памяти две формы поля balance из Project и проверяет точное место ошибки TS2322. T19 монтирует формы с синтетическим вводом и подменённым транспортом. Проверка типов всего приложения выполняется отдельно, её ошибки блокируют успешный результат CI.
