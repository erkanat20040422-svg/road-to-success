# Шрифты (T-06)

## Рекомендация

| Роль | Шрифт | Файл в репо | Кегль | Строка |
| --- | --- | --- | --- | --- |
| **Основной текст**: реплики, варианты, кнопки, поле ввода, `TopBar`, советник | **Ark Pixel 10px Proportional** (TakWolf), OFL | `web/public/fonts/ark-pixel/ark-pixel-10px-proportional-latin.otf.woff2`, 76 КБ | 10 логич. px | 12 логич. px |
| **Заголовки**: заставка уровня, «Карьерный паспорт», названия экранов, короткие плашки | **Press Start 2P** (codeman38), OFL | `web/public/fonts/press-start-2p/PressStart2P-Regular.ttf`, 118 КБ | 8 (или 16) логич. px | 10 (или 20) логич. px |

Почему так:

- **Ark Pixel 10px** — единственный кандидат, который одновременно лежит на целой сетке (1 пиксель = 100 из 1000 единиц), имеет полную кириллицу по `cmap`, даёт **48–57 символов** на 300 логических px (в среднем ~52, норма тикета 45–60) и весит 76 КБ. Это вариант `latin` из официального релиза: в нём латиница, кириллица и греческий, без иероглифов.
- **Press Start 2P** — классический 8×8 «аркадный» шрифт, моноширинный, 8 px на символ: ~37 символов на 300 px. Для абзацев слишком широкий, для заголовков из 2–5 слов хорош. В `TopBar` («Уровень 3 из 5 · Охота за вакансиями» = 36 символов = 288 px) он не влезет рядом со звёздами и кнопками, поэтому `TopBar` набираем Ark Pixel.
- Запасной вариант основного текста — **Galmuri9** (OFL, кириллица полная, ~48 символов на строку). Он заметно тяжелее (430 КБ из-за корейского), а нижние выносные у него всего 1 px (у «р», «у», «д» хвосты короткие).

## Кандидаты

Покрытие и метрики посчитаны скриптом по таблицам `cmap`, `hmtx` и контурам самих файлов, см. раздел «Проверка `cmap`». «Символов в строке» в колонке «скрипт» — это 300 / средняя ширина символа на реплике из прототипа. В колонке «страница» — сколько символов реально встало в первые 4 строки окна шириной 300 px в `docs/font-check.html`, Chrome.

| Шрифт | Источник | Лицензия | Родной кегль | Целая сетка | Кириллица по `cmap` | Символов на 300 px (скрипт / страница) | Размер | Вывод |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Ark Pixel 10px Prop.** | GitHub-релиз [TakWolf/ark-pixel-font](https://github.com/TakWolf/ark-pixel-font/releases/tag/2026.11.10) `2026.11.10`, файл `…-latin.otf.woff2` | OFL 1.1, без RFN | 10 px | да (100/1000) | 33 + 33 + 7/7, **нет пропусков** | ≈58 / 57·55·48·49 | 76 КБ | **основной** |
| **Press Start 2P** | [google/fonts](https://github.com/google/fonts/tree/main/ofl/pressstart2p) `ofl/pressstart2p` | OFL 1.1, RFN «Press Start 2P» | 8 px | да (125/1000) | 33 + 33 + 7/7, **нет пропусков** | ≈38 / 32·37·37·30 | 118 КБ (ttf) | **заголовки** |
| Galmuri9 | GitHub-релиз [quiple/galmuri](https://github.com/quiple/galmuri/releases/tag/v2.40.4) `v2.40.4` (страница грузит npm `galmuri@2.40.3`) | OFL 1.1 | 10 px | да (100/1000) | 33 + 33 + 7/7, нет пропусков | ≈52 / 49·52·45·46 | 430 КБ | запасной |
| Galmuri11 | тот же релиз | OFL 1.1 | 12 px | да (100/1200) | 33 + 33 + 7/7, нет пропусков | ≈42 / 32·37·42·34 | 505 КБ | широкий, мимо нормы |
| Ark Pixel 12px Prop. | тот же релиз Ark Pixel | OFL 1.1 | 12 px | да (100/1200) | 33 + 33 + 7/7, нет пропусков | ≈50 / — | 567 КБ | 4 строки по 14 px = 56 px, окно ~40 px; тяжёлый |
| Pixelify Sans | [google/fonts](https://github.com/google/fonts/tree/main/ofl/pixelifysans) `ofl/pixelifysans` | OFL 1.1 | нет (шаг ≈90,5 из 1000, ≈11 px) | **нет** | **нет О (U+041E) и П (U+041F)** | — / 49·44·44·45 | 79 КБ | **отклонён** |

Ещё проверено и отсеяно по `cmap` (полный вывод ниже):

- **без кириллицы:** Silkscreen, VT323, Micro 5, Jersey 10 (google/fonts), Fusion Pixel 8px, Galmuri7;
- **Galmuri11 Condensed:** нет `№`;
- **Fusion Pixel 10px:** латиница и кириллица те же, что у Ark Pixel 10px (это его сборка с добавленными CJK-шрифтами), выигрыша нет;
- **DotGothic16:** кириллица полная, но полноширинная (1 em на букву) и файл 2 МБ;
- **Pixel Operator** (CC0): у автора нет официального репозитория или релизов на GitHub, только агрегаторы (dafont, fontlibrary). По правилу тикета не скачивал.

## Проверка `cmap`

Скрипт (запуск `python3 -I check_cmap.py <файлы>`, нужен `fonttools` и `brotli` для woff2). Требуемый набор: 33 заглавные, 33 строчные, `« » — – № … ’`. «Пиксель» — НОД всех координат контуров и ширин кириллических глифов, «родной кегль» = UPM / пиксель.

```python
import sys
from math import gcd
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen

UPPER = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ"
LOWER = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя"
PUNCT = "«»—–№…’"
REQUIRED = UPPER + LOWER + PUNCT
SAMPLE = ("Привет! Я твой ИИ-советник. Сначала разберёмся, что тебе интересно: "
          "ответь на несколько вопросов — честно, без «правильных» ответов.")

def pixel_unit(font, chars):
    gs, cmap, g = font.getGlyphSet(), font.getBestCmap(), 0
    for ch in chars:
        name = cmap.get(ord(ch))
        if not name:
            continue
        g = gcd(g, int(round(font["hmtx"][name][0])))
        pen = RecordingPen()
        gs[name].draw(pen)
        for _, pts in pen.value:
            for x, y in pts:
                g = gcd(g, gcd(int(round(x)), int(round(y))))
    return g

for path in sys.argv[1:]:
    f = TTFont(path)
    cmap = f.getBestCmap()
    upm = f["head"].unitsPerEm
    missing = [c for c in REQUIRED if ord(c) not in cmap]
    unit = pixel_unit(f, UPPER + LOWER) or 1
    hhea = f["hhea"]
    adv = [f["hmtx"][cmap[ord(c)]][0] / unit for c in SAMPLE if ord(c) in cmap]
    avg = sum(adv) / len(adv)
    ru_adv = sorted({f["hmtx"][cmap[ord(c)]][0] // unit for c in LOWER if ord(c) in cmap})
    print(f"== {path.split('/')[-1]}  [{f['name'].getDebugName(4)}]")
    print(f"   UPM={upm}  пиксель={unit} ед.  родной кегль={upm / unit:g}px  "
          f"ascent/descent={hhea.ascent / unit:g}/{hhea.descent / unit:g}px")
    print(f"   кириллица: заглавных {sum(ord(c) in cmap for c in UPPER)}/33, "
          f"строчных {sum(ord(c) in cmap for c in LOWER)}/33, "
          f"знаки {sum(ord(c) in cmap for c in PUNCT)}/{len(PUNCT)}")
    print(f"   отсутствуют: {' '.join(missing) if missing else 'нет'}")
    print(f"   ширина строчных: {ru_adv} px; средняя на реплике {avg:.2f}px → "
          f"≈{300 / avg:.0f} симв. на 300px")
    print(f"   лицензия (name 13): {(f['name'].getDebugName(13) or '').splitlines()[0][:70]}")
```

Вывод для файлов, которые лежат в репозитории, и для основных кандидатов:

```
== ark-pixel-10px-proportional-latin.otf.woff2  [Ark Pixel 10px Prop latin Regular]
   UPM=1000  пиксель=100 ед.  родной кегль=10px  ascent/descent=11/-3px
   кириллица: заглавных 33/33, строчных 33/33, знаки 7/7
   отсутствуют: нет
   ширина строчных: [4, 5, 6, 7] px; средняя на реплике 5.20px → ≈58 симв. на 300px
   лицензия (name 13): This Font Software is licensed under the SIL Open Font License, Versio
== PressStart2P-Regular.ttf  [Press Start 2P Regular]
   UPM=1000  пиксель=125 ед.  родной кегль=8px  ascent/descent=8/0px
   кириллица: заглавных 33/33, строчных 33/33, знаки 7/7
   отсутствуют: нет
   ширина строчных: [8] px; средняя на реплике 8.00px → ≈38 симв. на 300px
   лицензия (name 13): This Font Software is licensed under the SIL Open Font License, Versio
== Galmuri9.woff2  [Galmuri9 Regular]
   UPM=1000  пиксель=100 ед.  родной кегль=10px  ascent/descent=10/-1px
   кириллица: заглавных 33/33, строчных 33/33, знаки 7/7
   отсутствуют: нет
   ширина строчных: [5, 6, 7, 8] px; средняя на реплике 5.72px → ≈52 симв. на 300px
   лицензия (name 13): This font software is licensed under the SIL Open Font License 1.1.
== Galmuri11.woff2  [Galmuri11 Regular]
   UPM=1200  пиксель=100 ед.  родной кегль=12px  ascent/descent=12/-2px
   кириллица: заглавных 33/33, строчных 33/33, знаки 7/7
   отсутствуют: нет
   ширина строчных: [6, 7, 8, 9, 10, 11] px; средняя на реплике 7.11px → ≈42 симв. на 300px
   лицензия (name 13): This font software is licensed under the SIL Open Font License 1.1.
== PixelifySans[wght].ttf  [Pixelify Sans Regular]
   UPM=1000  пиксель=1 ед.  родной кегль=1000px  ascent/descent=920/-280px
   кириллица: заглавных 31/33, строчных 33/33, знаки 7/7
   отсутствуют: О П
   ширина строчных: [494, 504, 556, 585, 586, 599, 676, 677, 760, 767, 849] px; средняя на реплике 529.63px → ≈1 симв. на 300px
   лицензия (name 13): This Font Software is licensed under the SIL Open Font License, Versio
== ark-pixel-12px-proportional-latin.otf.woff2  [Ark Pixel 12px Prop latin Regular]
   UPM=1200  пиксель=100 ед.  родной кегль=12px  ascent/descent=13/-3px
   кириллица: заглавных 33/33, строчных 33/33, знаки 7/7
   отсутствуют: нет
   ширина строчных: [5, 6, 7, 8, 9] px; средняя на реплике 6.04px → ≈50 симв. на 300px
   лицензия (name 13): This Font Software is licensed under the SIL Open Font License, Versio
```

У Pixelify Sans «пиксель = 1 ед.»: общий делитель координат равен 1, то есть контуры не лежат на целой сетке. Поэтому «родной кегль» и «символов на строку» для него бессмысленны. По шагу точек пиксель ≈ 90,5 ед., кегль ≈ 11 px, на нём шрифт и показан на странице.

Отсеянные (строки `ширина`/`лицензия` опущены):

```
== fusion-pixel-8px-proportional-latin.otf.woff2  [Fusion Pixel 8px Prop latin Regular]
   кириллица: заглавных 0/33, строчных 0/33, знаки 6/7
== fusion-pixel-10px-proportional-latin.otf.woff2  [Fusion Pixel 10px Prop latin Regular]
   кириллица: заглавных 33/33, строчных 33/33, знаки 7/7
   отсутствуют: нет
== Galmuri7.woff2  [Galmuri7 Regular]
   кириллица: заглавных 0/33, строчных 0/33, знаки 7/7
== Galmuri11-Condensed.woff2  [Galmuri11 Condensed]
   кириллица: заглавных 33/33, строчных 33/33, знаки 6/7
   отсутствуют: №
== Silkscreen-Regular.ttf  [Silkscreen Regular]
   кириллица: заглавных 0/33, строчных 0/33, знаки 6/7
== VT323-Regular.ttf  [VT323 Regular]
   кириллица: заглавных 0/33, строчных 0/33, знаки 7/7
== Micro5-Regular.ttf  [Micro 5 Regular]
   кириллица: заглавных 0/33, строчных 0/33, знаки 6/7
== Jersey10-Regular.ttf  [Jersey 10 Regular]
   кириллица: заглавных 0/33, строчных 0/33, знаки 6/7
== DotGothic16-Regular.ttf  [DotGothic16 Regular]
   кириллица: заглавных 33/33, строчных 33/33, знаки 7/7
   отсутствуют: нет
```

## Чёткость на ×2 / ×3 / ×4

Скриншот `docs/font-check.html` из headless Chrome (масштаб устройства 1), проверка: длина каждой горизонтальной и вертикальной серии чернильных пикселей должна делиться на k. Так ведёт себя шрифт, у которого каждый пиксель глифа стал квадратом k×k.

| Строка | ×2 | ×3 | ×4 |
| --- | --- | --- | --- |
| Ark Pixel 10px, заглавные | 1382/1382 = 100 % | 2073/2073 = 100 % | 2764/2764 = 100 % |
| Ark Pixel 10px, строчные / панграмма / «ЁЖ Й Щ Ъ…» | — | 1557/1557 = 100 % | 2904/2904, 1988/1988 = 100 % |
| Press Start 2P, заглавные | 1472/1472 = 100 % | — | 2944/2944 = 100 % |
| Pixelify Sans, заглавные (для сравнения) | — | 92 % (строчные) | 56 % |

Серых полупикселей при `-webkit-font-smoothing: none` нет ни у одного шрифта, на macOS сглаживание выключено полностью. Поэтому чёткость проверял кратностью серий, а не цветом.

## Метрики и высота строки

| | Ark Pixel 10px | Press Start 2P |
| --- | --- | --- |
| Заглавная Н / строчная н | 7 / 5 px | 8 / 6 px |
| Верх Й, Ё (над базовой линией) | 10 px | 8 px |
| Нижний выносной (р, у, д, щ) | −2 px | 0 px |
| `hhea` ascent / descent (= `OS/2` typo, win) | 11 / 3 | 8 / 0 (win descent 2,99) |
| Минимальная строка без наложений | **12 px** | **8 px**, рекомендую 10 |

Для T-07/T-08: 4 строки основного текста по 12 px = 48 логических px плюс отступы рамки. В `architecture.md` для `DialogBox` заложено ~40 px. Вопрос записан в тикете.

## Для T-07: `@font-face` и использование

Файлы в `web/public/` Vite отдаёт от корня сайта, путь `/fonts/...`.

```css
/* Ark Pixel 10px — основной текст. OFL, © TakWolf. Родная сетка 10 px. */
@font-face {
  font-family: "Ark Pixel 10px";
  src: url("/fonts/ark-pixel/ark-pixel-10px-proportional-latin.otf.woff2") format("woff2");
  font-weight: 400;
  font-style: normal;
  font-display: block; /* без мигания запасным шрифтом: экран и так ждёт ассеты */
}

/* Press Start 2P — заголовки. OFL, RFN «Press Start 2P». Родная сетка 8 px. */
@font-face {
  font-family: "Press Start 2P";
  src: url("/fonts/press-start-2p/PressStart2P-Regular.ttf") format("truetype");
  font-weight: 400;
  font-style: normal;
  font-display: block;
}

:root {
  --font-body: "Ark Pixel 10px", monospace;
  --font-title: "Press Start 2P", monospace;
}

.game-root {
  font-family: var(--font-body);
  font-size: calc(var(--u) * 10);   /* только родной кегль × целое: 10, 20 … */
  line-height: calc(var(--u) * 12);
  -webkit-font-smoothing: none;
  -moz-osx-font-smoothing: grayscale;
  font-synthesis: none;   /* жирного/курсива нет: синтетический жирный размажет пиксели */
  font-kerning: none;
  text-rendering: optimizeSpeed;
}

.title {
  font-family: var(--font-title);
  font-size: calc(var(--u) * 8);    /* или 16 для крупного заголовка */
  line-height: calc(var(--u) * 10);
}
```

Правила:

- Кегль только `родной × целое`: Ark Pixel — 10, 20, 30 логических px; Press Start 2P — 8, 16, 24. Любой другой (например 12 или 15) ломает сетку, и буквы плывут.
- У обоих шрифтов одно начертание. Выделение делаем цветом палитры, не `bold`.
- `letter-spacing` и `word-spacing` — только целые логические px или 0.
- Для `<input>`/`<textarea>` шрифт задать явно (`font: inherit`), иначе браузер возьмёт системный.

## Лицензии и файлы

| Папка | Файлы | SHA-256 шрифта |
| --- | --- | --- |
| `web/public/fonts/ark-pixel/` | `ark-pixel-10px-proportional-latin.otf.woff2`, `OFL.txt` | `da16afc7ab6e99777764f3d09a59f30c5f89eca5d8314f373a161cdcbb2e58b7` |
| `web/public/fonts/press-start-2p/` | `PressStart2P-Regular.ttf`, `OFL.txt` | `034c77f1f05ec89421e4a63f0e3a4ca1ecf852cc6d2bf611f126f275728e017d` |

- Файлы положены как есть, без подмножеств и конвертации. У Press Start 2P заявлено зарезервированное имя (RFN), а изменённую версию по OFL нельзя распространять под тем же именем, поэтому `ttf` не перегонял в `woff2`: в google/fonts есть только `ttf`, а тикет разрешает `ttf`, если `woff2` нет.
- У Ark Pixel RFN нет. Если позже захочется урезать файл до нужных символов, это допустимо по OFL, но имя семейства в подмножестве лучше сменить.
- Архивы, другие начертания и CJK-варианты в репозиторий не попали.

## Страница проверки

`docs/font-check.html` открывается двойным щелчком, сервер не нужен. Ark Pixel и Press Start 2P грузятся из `../web/public/fonts/`. Galmuri (npm `galmuri@2.40.3`, публикует автор) и Pixelify Sans (Google Fonts) берутся с CDN, им нужен интернет; статус загрузки виден у каждого шрифта.

- Проверено: Chrome, открытие из `file://`, все 5 шрифтов загружаются.
- Firefox не проверял: по `file://` он может не отдать шрифт из соседней папки. Тогда откройте страницу через локальный сервер из корня репозитория: `python3 -m http.server 8000` → `http://localhost:8000/docs/font-check.html`.
- На странице есть переключатели масштаба (×2/×3/×4) и высоты строки для диалогового окна и поле, куда можно вставить свою реплику. Счётчик справа показывает символы в каждой отрисованной строке.
