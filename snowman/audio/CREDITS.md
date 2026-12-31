# Звуковые материалы

Все записи взяты из открытой библиотеки [Freesound](https://freesound.org/) и опубликованы авторами под лицензией **Creative Commons 0 (CC0 1.0, общественное достояние)** — их можно свободно использовать, изменять и распространять, в том числе коммерчески, без обязательств по указанию авторства. Авторы указаны ниже из уважения к их работе.

Файлы в `originals/` — HQ MP3-превью, полученные с Freesound. В игре они декодируются через Web Audio API и используются как источник гранул и слоёв (нормализация громкости, обрезка по активным участкам, изменение высоты/скорости, фильтрация, гранулярное наложение). Копия записей также встроена в `js/audio-assets.js` (base64), чтобы игра работала без сети и с `file://`.

| Файл в проекте | Оригинал | Автор | Источник | Лицензия |
|---|---|---|---|---|
| `originals/snow_crush_01.mp3` | sfx_snow_crush-01.wav | bajko | https://freesound.org/people/bajko/sounds/378049/ | CC0 1.0 |
| `originals/snow_crush_02.mp3` | sfx_snow_crush-02.wav | bajko | https://freesound.org/people/bajko/sounds/378054/ | CC0 1.0 |
| `originals/snow_crush_03.mp3` | sfx_snow_crush-03.wav | bajko | https://freesound.org/people/bajko/sounds/378053/ | CC0 1.0 |
| `originals/snowball_hit_02.mp3` | sfx_snowball_hit-02.wav | bajko | https://freesound.org/people/bajko/sounds/378059/ | CC0 1.0 |
| `originals/snow_block_pat.mp3` | snow block of snow igloo brick put down crunch or hit or pat (works at low level).wav | kyles | https://freesound.org/people/kyles/sounds/450848/ | CC0 1.0 |
| `originals/ball_medium.mp3` | Snow Crunching - Ball on Snow - (Pt 4 - Medium Speed) | el_boss | https://freesound.org/people/el_boss/sounds/751706/ | CC0 1.0 |
| `originals/snow_footsteps.mp3` | footsteps in fresh snow | florianreichelt | https://freesound.org/people/florianreichelt/sounds/453168/ | CC0 1.0 |
| `originals/snow_impact.mp3` | JM_IMPACT_01a - Snow on cement.wav | Julien_Matthey | https://freesound.org/people/Julien_Matthey/sounds/167076/ | CC0 1.0 |

Описания оригиналов (с сайта Freesound):

- bajko, `sfx_snow_crush-01/02/03.wav` — «Crushing of snow ball. Recorded by Olympus LS-11.»
- bajko, `sfx_snowball_hit-02.wav` — «Snowball hit. Recorded by Olympus LS-11.»
- kyles, `snow block …` — снежный блок/ком, который кладут, ударяют или слегка прихлопывают (подходит для низкого уровня).
- el_boss, `Snow Crunching - Ball on Snow` — серия записей хруста снежного шара на снегу; автор рекомендует случайно комбинировать части и учитывать скорость качения в играх.
- florianreichelt, `footsteps in fresh snow` — шаги по свежему снегу.
- Julien_Matthey, `JM_IMPACT_01a - Snow on cement.wav` — удар снега (используется в фильтрованном низкочастотном виде для массы нижнего шара).

Текст лицензии CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/

Freesound и авторы записей не являются партнёрами и не одобряют этот проект; названия приведены для указания источника.
