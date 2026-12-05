const translations = new Map(`
Обзор|Overview
Оценка предметов|Price check
Валюты|Currency
Проверка карт|Map check
Кампания|Campaign
Журнал забегов|Run journal
Сделки|Trades
Поиск и тайник|Search and stash
Билд|Build
Билд и экипировка|Build and gear
Крафт|Crafting
Фильтры и заметки|Filters and notes
Настройки|Settings
Выберите модули для меню, хоткеев и оверлея. История и настройки сохраняются.|Choose modules for the menu, shortcuts and overlay. History and settings are kept.
Модули|Modules
Показать карточку кампании|Show campaign panel
Следующий шаг|Next step
Задачи этой зоны отмечены.|The objectives in this area are complete.
Автоотслеживание выключено. Подключите Client.txt в настройках.|Automatic tracking is off. Connect Client.txt in settings.
Ожидание перехода из Client.txt. Если зона не меняется, проверьте путь к журналу английского клиента.|Waiting for an area change in Client.txt. If the area does not change, check the path to the English client's log.
⚙ Настройки|⚙ Settings
Интерфейс|Interface
Торговля и карты под рукой|Trade and mapping at a glance
Оцените предмет, проверьте карту и отследите забег из одной панели.|Price an item, check a map and track your run from one companion.
Оценить предмет|Check an item
Настроить оверлей|Set up overlay
Аффиксы, DPS и похожие лоты|Affixes, DPS and similar listings
Divine, Chaos и конвертер|Divine, Chaos and calculator
Предупреждения под ваш билд|Warnings tailored to your build
Маршрут и постоянные бонусы|Route and permanent bonuses
Таймер, история и прибыль|Timer, history and profit
Очередь и шаблоны ответов|Queue and reply templates
Игровой журнал|Game log
Настроить журнал|Set up log
В игре|In game
Скопируйте предмет через Ctrl+C, затем вызовите карточку.|Copy an item with Ctrl+C, then open the card.
Вставьте английский текст предмета. Выберите аффиксы и уточните пороги перед поиском.|Paste English item text. Select affixes and adjust thresholds before searching.
Курсы обмена для выбранной лиги. Данные poe.ninja.|Exchange rates for the selected league, provided by poe.ninja.
Проверьте Waystone или Tablet по профилю вашего билда.|Check a Waystone or Tablet against your build profile.
Цели по текущей зоне, постоянные награды и прогресс персонажей.|Current zone objectives, permanent rewards and character progress.
Время на карте, расходы и результат в Divine Orb.|Time on map, costs and returns in Divine Orbs.
Торговые сообщения из Client.txt и очередь покупателей.|Trade messages from Client.txt and your buyer queue.
Сохраните строки поиска и сравнивайте снимки стоимости вкладок.|Save search strings and compare tab valuations.
Импортируйте билд PoB2, ведите список камней и сравнивайте предметы.|Import PoB2 builds, track required gems and compare gear.
Проверяйте применимость валюты и сохраняйте шаги крафта.|Check currency applicability and save crafting steps.
Редактируйте свой .filter, держите под рукой заметки и чек-листы.|Edit your .filter and keep notes and checklists handy.
Подключите игровой журнал и настройте положение панелей и клавиши.|Connect the game log and customize overlay position and shortcuts.
Client.txt ещё не подключён|Client.txt is disconnected
Client.txt подключён|Client.txt connected
Зона неизвестна|Zone unknown
Ожидание Client.txt|Waiting for Client.txt
Вставьте текст предмета|Paste item text
Наведите курсор на предмет и нажмите хоткей оценки.|Hover over the item and press the price-check shortcut.
Отпустите клавиши хоткея и повторите оценку.|Release the shortcut keys and try again.
Игра не приняла команду копирования. Проверьте, что игра и оверлей запущены с одинаковыми правами.|The game did not accept the copy command. Check that the game and overlay run with the same privileges.
Предмет не скопирован. Наведите курсор на предмет и нажмите хоткей снова.|No item was copied. Hover over the item and press the shortcut again.
Разобрать текст|Parse item
Вставить из буфера|Paste from clipboard
Предмет|Item
Избранное и история|Favorites and history
Последние запросы|Recent searches
Избранных предметов пока нет.|No favorite items yet.
История пока пуста.|No recent searches.
Открыть|Open
Убрать|Remove
Поиск…|Searching…
Найти похожие лоты|Find similar listings
Та же база|Same base
Не ниже уровня предмета|At least this item level
То же осквернение|Same corruption state
Похожий DPS|Similar DPS
Включить офлайн|Include offline listings
Подобрать моды|Suggest modifiers
Сбросить моды|Clear modifiers
Загрузка фильтров Trade…|Loading Trade filters…
Повторить загрузку фильтров|Retry loading filters
Нет фильтра Trade|No Trade filter
Локальный мод|Local modifier
Лига поиска|Search league
Мин.|Min.
Макс.|Max.
Поиск без аффиксов. Цены показывают общий рынок, а редкие вещи могут стоить иначе.|This search has no affix filters. Individual rare items can sell for different prices.
Для поиска по разным базам выберите моды или DPS.|Choose modifiers or DPS before searching across bases.
Сохранить в избранное|Add to favorites
Модификаторы и фильтры|Modifiers and filters
Загрузить фильтры Trade|Load Trade filters
Загрузка…|Loading…
Модификаторы в тексте отсутствуют.|No modifiers found in the copied text.
Включить мод в поиск|Include this modifier
Открыть официальный Trade|Open official Trade
Открыть поиск на Trade|Open search on Trade
Выставленный лот|Listing
Нет лотов с опубликованной ценой.|There are no listings with a published price.
⛔ Опасно|⛔ Dangerous
△ С риском|△ Risky
✓ Подходит|✓ Suitable
◇ Требуется проверка|◇ Review needed
✓ Разрешено|✓ Allowed
Опасно|Dangerous
С риском|Risky
Разрешить|Allow
Профиль|Profile
Применить|Apply
Правила билда|Build rules
Проверка предмета|Item check
Текст Waystone или Tablet|Waystone or Tablet text
Новый профиль|New profile
Создать|Create
Удалить|Remove
Правил пока нет.|No rules yet.
Регулярное выражение · && для сочетаний|Regular expression · && combines conditions
Уровень|Level
Почему это важно|Why this matters
Добавить правило|Add rule
В тексте карты нет распознанных модификаторов.|No recognized modifiers in the copied map.
Этот предмет не распознан как Waystone или Tablet.|This item is not a recognized Waystone or Tablet.
Проверьте, откуда билд восстанавливает ресурсы.|Check how this build recovers resources.
Скорость восстановления может упасть.|Recovery rate may be reduced.
Получаемый стихийный урон может вырасти.|Incoming elemental damage may increase.
Выше риск резкого входящего урона.|Higher risk of damage spikes.
Проверьте защиту билда от отражённого урона.|Check how the build handles reflected damage.
Биржа валют|Currency exchange
Обновление…|Refreshing…
Обновить|Refresh
Категория|Category
Валюта|Currency
Фрагменты|Fragments
Фильтр|Filter
Только избранное|Favorites only
Конвертер|Calculator
Количество|Quantity
Валюта или ID|Currency name or ID
Рассчитать|Convert
Нет курсов по этому запросу. Обновите данные для выбранной лиги.|No matching rates. Refresh the selected league's data.
Текущая зона|Current zone
Выполнено|Done
Постоянный бонус|Permanent bonus
Необязательная цель|Optional objective
Для этой зоны нет подсказки. Можно добавить свою.|No tip for this zone. You can add one below.
Подключите Client.txt или выберите зону вручную.|Connect Client.txt or enter a zone manually.
Сейчас|Now
Профиль персонажа|Character profile
Переключить|Switch
Название зоны|Zone name
Выбрать зону|Set zone
Маршрут|Route
Акт|Act
Все акты|All acts
Название или награда|Zone or reward
Найти|Find
По этому запросу ничего нет.|No matches.
Своя подсказка|Custom tip
Зона|Zone
Цель|Objective
Награда|Reward
Добавить|Add
Ожидание карты|Waiting for a map
Забег идёт|Run in progress
На паузе|Paused
Ожидание|Standing by
Завершить|Finish
Текущий забег|Current run
Добыча, Divine|Loot, Divine
Расходы, Divine|Cost, Divine
Стратегия|Strategy
Сохранить расчёт|Save valuation
Карта|Map
Начать забег|Start run
Добавить лут по курсу · предмет; количество|Add loot at market rates · item; quantity
Оценить добычу|Value loot
Пока нет завершённых забегов.|No completed runs yet.
Последние забеги|Recent runs
Исправить|Edit
Сохранить|Save
Без стратегии|No strategy
Лут, Divine|Loot, Divine
Новая|New
В очереди|Queued
Завершена|Completed
Закрыта|Closed
Покупатели|Buyers
Копировать ответ|Copy reply
В очередь|Queue
Готово|Complete
Закрыть|Close
Новых запросов пока нет.|No purchase requests yet.
Шаблон ответа|Reply template
Текст · {player}, {item}, {price}|Message · {player}, {item}, {price}
Ответ копируется в буфер. Вставьте его в игровой чат.|Replies are copied to the clipboard. Paste them into game chat.
Поисковые строки|Search strings
Имя пресета|Preset name
Один фрагмент на строку · ! исключает|One term per line · ! excludes
Собрать строку|Generate search string
Скопировать последнюю|Copy latest
Копировать|Copy
Сохранённых строк пока нет.|No saved search strings.
Снимок тайника|Stash snapshot
Вкладка|Tab
Список · предмет; количество|List · item; quantity
Сохранить снимок|Save snapshot
Оценка использует курс выбранной лиги. Предметы без курса перечисляются отдельно.|Values use the selected league's rates. Unpriced items are listed separately.
Снимков в этой лиге пока нет.|No snapshots for this league.
Код экспорта или XML|Export code or XML
Импортировать|Import
Добавьте камни или импортируйте билд.|Add gems or import a build.
Камень или предмет|Gem or item
Добавить в список|Add to checklist
Уровень персонажа|Character level
Сохранить уровень|Save level
Уже доступен|Available now
Новых предметов по уровню нет.|No new items available at this level.
Сравнение экипировки|Compare gear
Текущий предмет|Current item
Новый предмет|New item
Сравнить|Compare
Параметр|Attribute
Сравнить моды|Compare modifiers
Есть у текущего предмета|Present on current item
Отличается|Different
У нового предмета модов нет.|No modifiers on the new item.
Из импорта|Imported
В сравнение|Use in comparison
Импортированных предметов пока нет.|No imported items.
Проверка базы|Check base
Текст базы|Base item text
Проверьте условия|Check conditions
Ограничено|Restricted
Данные недоступны.|Data unavailable.
Чек-лист проверяет редкость и состояние базы. Свободные слоты и особые ограничения сверяйте в игре.|This check covers base rarity and condition. Check free affix slots and special restrictions in game.
Базы и пулы модов · PoE2DB|Bases and modifier pools · PoE2DB
Справочник · PoE2 Wiki|Reference · PoE2 Wiki
План крафта|Crafting plan
Название|Name
Шаги|Steps
Добавить план|Add plan
Сохранённых планов пока нет.|No saved plans.
Лут-фильтр|Loot filter
Имя файла|File name
Текст .filter|.filter content
Загрузить файл|Load file
Скачать .filter|Download .filter
Открыть FilterBlade|Open FilterBlade
Заметки и чек-листы|Notes and checklists
Заголовок|Title
Заметка или одна задача|Note or task
Закрепить в игровом HUD|Pin to in-game HUD
Открепить|Unpin
Закрепить|Pin
Заметок пока нет.|No notes yet.
Игра и лига|Game and league
Выбрать Client.txt|Browse for Client.txt
Лига|League
Игровые панели|Overlay windows
Закрепить HUD поверх игры|Pin HUD over the game
Угол HUD|HUD corner
Открывать карточки|Open panels
У курсора|At the cursor
Правый верхний|Top right
Левый верхний|Top left
Правый нижний|Bottom right
Левый нижний|Bottom left
Масштаб HUD|HUD scale
Непрозрачность HUD|HUD opacity
Пример игровой панели|Preview item panel
Разместить HUD|Position HUD
Наведите курсор на предмет и нажмите хоткей оценки. Esc закрывает карточку. Пустой хоткей отключает действие.|Hover over the item and press the price-check shortcut. Esc closes the panel. Clear a shortcut to disable it.
Скопировано|Copied
Предмет сохранён|Item saved
Параметры игры обновлены|Game settings updated
Забег|Run
Пауза|Paused
Ожидание зоны|Waiting for a zone
Нужен английский текст предмета из PoE 2.|Paste English item text from PoE 2.
Заполните обязательные поля.|Fill in all required fields.
Выберите тип|Select a type
Свежие лоты|Recent listings
Справочник баз|Base reference
Справочник аффиксов|Affix reference
Загрузить справочник|Load reference
Поиск по базам|Find a base
Поиск по аффиксам|Find an affix
Класс|Class
Пул аффиксов|Affix pool
Пул этой базы|Pool for this base
Аффикс|Affix
Группа|Group
Мин. iLvl|Min. iLvl
Уровень предмета|Item level
Нет аффиксов по этим условиям.|No affixes meet these conditions.
База не найдена.|Base not found.
Укажите название базы.|Enter a base name.
Основной|Main
По умолчанию|Default
`.trim().split('\n').map(line=>line.split('|')))
const fragments = [
 [/^(\d+) лотов в выборке · (\d+) продавцов$/,'$1 sampled listings · $2 sellers'],[/^Максимум для /,'Maximum for '],[/^Минимум для /,'Minimum for '],[/^Избранное · /,'Favorite · '],[/^Требуемый уровень /,'Required level '],
 [/^Смертей: /,'Deaths: '],[/^Результат · /,'Results · '],[/^Правка · /,'Edit · '],
 [/^Отмечено (\d+) из (\d+)$/,'$1 of $2 complete'],[/^(\d+) совпадений · /,'$1 matches · '],
 [/^(\d+) забегов/,'$1 runs'],[/^(\d+) камней$/,'$1 gems'],[/^(\d+) предметов$/,'$1 items'],
 [/^Среднее /,'Average '],[/ Divine прибыли$/,' Divine profit'],[/Divine\/ч$/,'Divine/h'],
 [/ · Без курса: /,' · Unpriced: '],[/^Мало сопоставимых лотов \((\d+)\)\.$/,'Few comparable listings ($1).'],
 [/^Медиана (.*) по (\d+) выставленным лотам в этой валюте\.$/,'Median $1 across $2 listings in this currency.'],
 [/^Trade недоступен: /,'Trade unavailable: '],[/^Журнал: /,'Log: '],[/^Последний переход: /,'Last area change: '],[/^Нет курса для: /,'No rate for: '],
 [/^Локальная служба: /,'Local service: '],[/^Курсы: /,'Rates: '],[/^Хранилище: /,'Storage: '],
 [/^Хоткеи заняты или неверны: /,'Shortcuts unavailable: '],[/^Запрос от /,'Request from ']
]
export function translate(value){
 const original=String(value??'')
 const clean=original.trim()
 let next=translations.get(clean)||clean
 for(const [pattern,replacement] of fragments)next=next.replace(pattern,replacement)
 return next===clean?original:original.replace(clean,next)
}
export function translateTree(root){
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
 while(walker.nextNode()){
   const node=walker.currentNode
   if(!node.parentElement?.closest('code,textarea,option[value]'))node.data=translate(node.data)
   else if(node.parentElement?.matches('option[value]'))node.data=translate(node.data)
 }
 for(const node of root.querySelectorAll('[aria-label],[placeholder]')){
   for(const name of ['aria-label','placeholder']){
     const value=node.getAttribute(name)
     if(value)node.setAttribute(name,translate(value))
   }
 }
}
