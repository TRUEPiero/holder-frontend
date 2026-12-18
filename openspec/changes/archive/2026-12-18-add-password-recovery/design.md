# Design
## Context
На a508e77 сценарий BF07 (F15) отсутствует. app/pages/login/index.vue показывает features/login/ui/AuthByEmailForm.vue. Клиентский auth.global.ts использует guestDestination из app/composables/signup.ts. В b3b5834 маршруты modules/user/src/modules/user/routes.ts открыты до deriveUser.

## Goals / Non-Goals
Восстановить доступ гостя без зависимости от проекта, ролей и пагинации. Сохранить регистрацию и единый механизм обновления сессии A04–A07. Отдельной проверки кода API не предоставляет.

## Decisions
1. Ссылка ведёт на app/pages/password/reset.vue. Разрешить password-reset в guestDestination независимо от signup.current и направлять авторизованного к проектам. До определения сессии скрывать форму. Сохранить no_prefix и обработку старых /en ссылок.
2. Страница импортирует PasswordRecoveryForm из features/password-recovery/index.ts. Компонент владеет шагом, черновиком, ошибкой и блокировкой. Использовать UForm, UFormField, UInput и UButton. Код хранить строкой с autocomplete one-time-code. Смена адреса, уход и смена сессии инвалидируют поколение запросов и очищают секреты. Смена проекта не участвует. Исключить signup, Pinia, SSR payload, URL, постоянные хранилища и логи для черновика.
3. Через app/components/entities/user/index.ts экспортировать requestReset(email) и confirmReset(input). Через useApi() вызвать Eden user.password.reset.send.post({email}) и user.password.reset.check.post({email, verify_code, password}). POST /user/password/reset/send и /user/password/reset/check успешны только при 200 и true. Email после trim до 254 символов без изменения регистра, код до 64 символов с ведущими нулями, пароль 8–256 без trim. Повтор проверяется локально.
4. В app/composables/api.ts исключить из refresh только эти два дополнительных публичных пути. Не повторять POST автоматически. Общая блокировка отправки, повтора и подтверждения. Принятый повтор заменяет код, очистить ввод кода. При 422 INVALID_CONFIRMATION или VERIFY предложить проверить код или запросить новый. При 429 предложить подождать, при 503 DELIVERY_FAILED показать нейтральную ошибку, при неверном ответе или обрыве после подтверждения предложить проверить вход. Ошибки выводить у формы без сырого description.
5. По identity.ts сброс отзывает сессии, снимает привязку Telegram и отключает подписки. Предупредить до отправки check. После успеха очистить локальный контекст и открыть вход без автоматической авторизации.

## Risks / Trade-offs
Лимиты и срок кода задаёт сервер в confirmation.ts. Точный таймер требует retryAfter или expiresAt. Единый текст не скрывает сетевые различия при отказе доставки. Приёмка доставки требует изолированного ящика. Общий auth.global.ts сверять с BF08 независимо от порядка применения.
