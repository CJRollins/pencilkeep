'use strict';
/* Paper minis. Each figure is a list of [fill, line width, SVG path] on a 200 x 250 card, back to front.
   The numbers beside each figure are its 5.5e statistics: ab = Str Dex Con Int Wis Cha, sv = saves it is proficient in,
   atk = one attack a line: name | to hit | damage | reach or range in feet | extra dice with Advantage.
   Monster numbers come from SRD 5.2.1; heroes are sample level 3 characters.
   fill: a pencil colour, '' for bare paper, or null for a line with no fill. Add one here and it shows up in the Minis tray. */
const PEN = { ink: '#2b2b34', red: '#d8443c', blue: '#3b78c2', green: '#5c9e47', gold: '#efb32f', orange: '#ea7d2c', brown: '#a9713f', skin: '#f0bf97', grey: '#9aa0ad', dark: '#565866', violet: '#8a63b5', bone: '#ece4cf', teal: '#3f9c9a', pink: '#e78fa3' };
const oval = (x, y, a, b = a) => `M${x - a} ${y}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0Z`;
const P_ = PEN;
const FIGS = {
  knight: { name: 'Knight', hp: 24, c: P_.blue, pc: true, ac: 18, ab: [16, 10, 14, 8, 12, 13], sv: [0, 2], atk: 'Longsword | +5 | 1d8+3 slashing | 5\nJavelin | +5 | 1d6+3 piercing | 5 or 30/120', art: [
    [P_.grey, 3, 'M76 180L70 238L96 238L99 190L103 190L106 238L132 238L124 180Z'], [null, 2, 'M73 212L97 212M105 212L129 212'],
    [P_.grey, 3, 'M122 112Q152 114 162 150L146 160Q136 136 118 138Z'],
    [P_.grey, 3, 'M148 148L144 44L152 26L160 44L158 148Z'], [null, 1.5, 'M152 40L153 140'], [P_.gold, 3, 'M134 146L172 144L172 153L134 155Z'], [P_.brown, 3, 'M149 154L158 154L158 174L149 174Z'],
    [P_.red, 3, 'M70 112Q100 98 130 112L130 188Q114 196 100 188Q86 196 70 188Z'], [P_.brown, 3, 'M70 152Q100 160 130 152L130 161Q100 169 70 161Z'],
    [P_.red, 3, 'M100 44Q92 14 124 12Q148 16 146 48Q130 30 108 46Z'],
    [P_.grey, 3.5, 'M72 102Q64 42 100 40Q136 42 128 102Q100 112 72 102Z'], [P_.ink, 2, 'M75 72L125 72L123 81L104 82L104 100L96 100L96 82L77 81Z'], [null, 1.5, 'M84 92L84 96M90 90L90 94M112 90L112 94M118 92L118 96'],
    [P_.blue, 3.5, 'M22 122Q50 108 78 122Q82 172 50 196Q18 172 22 122Z'], [P_.gold, 2.5, 'M45 114L55 114L55 140L78 140L78 150L55 150L55 190L45 190L45 150L22 150L22 140L45 140Z']] },
  wizard: { name: 'Wizard', hp: 14, c: P_.violet, pc: true, ac: 12, ab: [8, 14, 14, 16, 12, 10], sv: [3, 4], atk: 'Fire Bolt | +5 | 1d10 fire | 120\nDagger | +4 | 1d4+2 piercing | 5 or 20/60', art: [
    [P_.brown, 3.5, 'M154 240L148 50L156 50L163 240Z'], [P_.gold, 3, oval(152, 36, 15)], [null, 2, 'M152 10L152 16M128 18L133 23M176 18L171 23M124 38L131 38M174 38L181 38'],
    [P_.blue, 3.5, 'M100 98Q68 112 50 238Q100 250 148 238Q136 112 100 98Z'], [null, 2, 'M78 170Q74 206 72 236M122 176Q126 206 126 238'], [P_.gold, 2, 'M66 204l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1zM116 196l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z'],
    [P_.blue, 3, 'M122 118Q154 122 168 146L156 166Q134 156 116 158Z'], [P_.skin, 3, oval(161, 152, 9)], [P_.blue, 3, 'M78 120Q50 134 44 168L62 176Q74 156 88 152Z'], [P_.skin, 3, oval(52, 175, 9)],
    [P_.skin, 3, 'M78 64L122 64L120 92Q100 104 80 92Z'], [P_.bone, 3, 'M78 86Q72 146 100 174Q128 146 122 86Q110 96 100 92Q90 96 78 86Z'], [null, 1.8, 'M90 104Q88 132 98 156M108 104Q112 130 104 152'], [P_.ink, 1, oval(91, 78, 2.6) + oval(109, 78, 2.6)], [P_.skin, 2.5, 'M97 78Q92 92 101 92Q106 90 103 78'],
    [P_.violet, 3.5, 'M68 64Q88 34 76 6Q118 14 134 64Q100 76 68 64Z'], [P_.violet, 3.5, 'M46 66Q100 48 156 66Q100 88 46 66Z'], [null, 2, 'M72 58Q100 66 130 57']] },
  rogue: { name: 'Rogue', hp: 18, c: P_.dark, pc: true, ac: 14, ab: [8, 17, 14, 13, 12, 10], sv: [1, 3], atk: 'Shortsword | +5 | 1d6+3 piercing | 5\nShortbow | +5 | 1d6+3 piercing | 80/320', art: [
    [P_.dark, 3.5, 'M100 26Q58 34 60 92Q36 150 42 234L158 234Q164 150 140 92Q142 34 100 26Z'],
    [P_.brown, 3, 'M82 172L76 240L98 240L100 188L102 240L124 240L118 172Z'], [P_.green, 3, 'M80 106Q100 114 120 106L124 180Q100 190 76 180Z'], [P_.brown, 2.5, 'M78 146L122 146L123 156L77 156Z'], [null, 2, 'M84 110L118 144'],
    [P_.dark, 3, 'M78 114Q52 130 46 160L60 168Q70 148 84 144Z'], [P_.dark, 3, 'M122 114Q148 130 154 160L140 168Q130 148 116 144Z'], [P_.skin, 2.5, oval(52, 166, 8) + oval(148, 166, 8)],
    ['', 3, 'M44 172L22 212L34 204L58 178Z'], ['', 3, 'M156 172L178 212L166 204L142 178Z'], [P_.brown, 2.5, 'M38 164L62 180L58 186L34 170ZM162 164L138 180L142 186L166 170Z'],
    [P_.ink, 3, 'M76 62Q100 42 124 62Q128 94 100 108Q72 94 76 62Z'], [P_.skin, 2.5, 'M82 72Q100 62 118 72L116 84L84 84Z'], [P_.ink, 1, 'M87 75L97 78L88 80ZM113 75L103 78L112 80Z'], [P_.red, 2.5, 'M80 84L120 84Q120 98 100 108Q80 98 80 84Z']] },
  ranger: { name: 'Ranger', hp: 20, c: P_.green, pc: true, ac: 15, ab: [12, 16, 14, 10, 14, 8], sv: [0, 1], atk: 'Longbow | +5 | 1d8+3 piercing | 150/600\nShortsword | +5 | 1d6+3 piercing | 5', art: [
    [P_.brown, 3, 'M124 86L142 74L150 128L134 134Z'], [P_.red, 2, 'M126 86L120 62L130 70L134 58L140 78Z'],
    [P_.brown, 3, 'M80 176L74 240L98 240L100 190L103 240L126 240L120 176Z'], [P_.green, 3.5, 'M74 110Q100 98 126 110L132 188L66 188Z'], [P_.brown, 2.5, 'M72 150L128 150L129 160L71 160Z'], [null, 2, 'M78 188L80 178M92 188L93 176M108 188L107 176M120 188L119 178'],
    [P_.green, 3, 'M124 114Q134 132 116 146L100 138L108 128Z'], [P_.green, 3, 'M78 114L40 122L40 138L80 138Z'], [P_.skin, 3, oval(35, 130, 9) + oval(103, 133, 8)],
    [null, 5, 'M44 44Q8 130 44 218'], [null, 1.8, 'M44 44L104 132L44 218'], [null, 3, 'M106 131L10 129'], [P_.grey, 2, 'M14 123L0 129L14 135Z'],
    [P_.skin, 3, 'M80 62L120 62Q122 100 100 104Q78 100 80 62Z'], [P_.ink, 1, oval(90, 80, 2.8) + oval(108, 80, 2.8)], [null, 2, 'M93 94Q99 97 106 93'],
    [P_.green, 3.5, 'M68 74Q70 30 116 34Q138 44 130 76Q112 58 84 62Q74 66 68 74Z'], [P_.green, 3, 'M116 36Q142 24 156 34Q142 48 128 52Z']] },
  cleric: { name: 'Cleric', hp: 22, c: P_.gold, pc: true, ac: 18, ab: [14, 10, 14, 10, 16, 12], sv: [4, 5], atk: 'Mace | +4 | 1d6+2 bludgeoning | 5\nGuiding Bolt | +5 | 4d6 radiant | 120', art: [
    [P_.brown, 3.5, 'M150 158L156 158L160 76L148 76Z'], [P_.grey, 3, oval(154, 58, 19)], [null, 3, 'M154 39L154 30M135 58L126 58M173 58L182 58M141 45L135 38M167 45L173 38'],
    ['', 3.5, 'M100 100Q70 106 56 238Q100 250 144 238Q130 106 100 100Z'], [P_.gold, 3, 'M88 104L112 104L118 244L82 244Z'], [P_.red, 2.5, 'M95 130L105 130L105 144L118 144L118 154L105 154L105 184L95 184L95 154L82 154L82 144L95 144Z'],
    ['', 3, 'M122 112Q152 118 164 148L150 164Q134 148 118 150Z'], [P_.skin, 3, oval(154, 156, 9)], ['', 3, 'M78 112Q50 122 40 152L56 166Q70 148 84 148Z'], [P_.gold, 3, oval(40, 160, 17)], [P_.gold, 2, 'M40 134L40 140M40 180L40 186M14 160L20 160M60 160L66 160'], [null, 2, 'M32 160L48 160M40 152L40 168'],
    [P_.brown, 3, 'M70 104Q62 40 100 38Q138 40 130 104Q122 112 116 100L84 100Q78 112 70 104Z'], [P_.skin, 3, 'M80 66Q100 56 120 66Q122 100 100 104Q78 100 80 66Z'], [P_.ink, 1, oval(91, 80, 2.8) + oval(109, 80, 2.8)], [null, 2, 'M93 92Q100 98 107 92'], [P_.gold, 2.5, 'M76 56Q100 46 124 56L123 64Q100 54 77 64Z']] },
  goblin: { name: 'Goblin', cr: '1/4', hp: 10, c: P_.green, ac: 15, ab: [8, 15, 10, 10, 8, 8], sv: [], atk: 'Scimitar | +4 | 1d6+2 slashing | 5 | adv 1d4\nShortbow | +4 | 1d6+2 piercing | 80/320 | adv 1d4', art: [
    [P_.green, 3, 'M78 196L66 238L90 238L98 204L104 238L130 238L120 196Z'], [P_.brown, 3.5, 'M72 148Q100 138 126 148L134 204L118 198L108 208L98 198L86 208L78 198L64 204Z'], [null, 2, 'M70 176L130 172'],
    [P_.green, 3, 'M122 152Q150 154 158 130L146 122Q138 138 120 138Z'], ['', 3, 'M146 124L140 72L158 56L164 122Z'], [P_.brown, 2.5, 'M138 120L170 116L171 125L139 129Z'],
    [P_.green, 3, 'M74 152Q48 162 44 188L56 194Q64 176 82 172Z'], [P_.green, 2.5, 'M44 186L34 200M48 190L44 206M54 192L54 206'],
    [P_.green, 3.5, 'M66 96Q34 72 8 76Q24 110 66 124Z'], [P_.green, 3.5, 'M134 96Q166 72 192 76Q176 110 134 124Z'], [P_.pink, 1.5, 'M58 100Q38 86 22 84Q36 104 58 114ZM142 100Q162 86 178 84Q164 104 142 114Z'],
    [P_.green, 3.5, 'M60 106Q60 66 100 64Q140 66 140 106Q138 146 100 154Q62 146 60 106Z'], [P_.gold, 2.5, 'M72 96Q82 84 94 100Q82 108 72 96ZM128 96Q118 84 106 100Q118 108 128 96Z'], [P_.ink, 1, oval(85, 98, 3) + oval(115, 98, 3)], [P_.green, 2.5, 'M96 100Q88 120 101 120Q110 118 104 100'],
    ['', 2.5, 'M74 126Q100 142 126 126Q118 146 100 146Q82 146 74 126Z'], [null, 1.8, 'M82 131L86 139L91 133L96 142L101 134L107 142L111 133L116 138L119 130']] },
  skeleton: { name: 'Skeleton', cr: '1/4', hp: 13, c: P_.grey, ac: 14, ab: [10, 16, 15, 6, 8, 5], sv: [], atk: 'Shortsword | +5 | 1d6+3 piercing | 5\nShortbow | +5 | 1d6+3 piercing | 80/320', art: [
    [P_.bone, 2.8, 'M86 176L80 206L74 238L94 238L90 208L96 178ZM114 176L118 206L112 238L132 238L128 208L106 178Z'], [P_.bone, 3, 'M76 164Q100 156 124 164L118 184L104 178L96 178L82 184Z'],
    [P_.bone, 2.5, 'M95 106L105 106L105 164L95 164Z'], [P_.bone, 2.8, 'M66 112Q100 100 134 112Q136 126 128 146Q100 156 72 146Q64 126 66 112Z'], [null, 3, 'M70 122Q100 134 130 122M72 133Q100 146 128 133M76 144Q100 154 124 144M100 108L100 152'],
    [P_.bone, 2.8, 'M130 110L150 130L156 156L146 158L140 136L122 120Z'], [P_.grey, 3, 'M148 152L138 48L148 32L158 46L160 152Z'], [P_.brown, 2.5, 'M134 150L172 146L172 155L135 159Z'],
    [P_.bone, 2.8, 'M70 110L48 134L38 160L48 164L58 140L78 122Z'], [P_.brown, 3, oval(38, 170, 24)], [P_.grey, 2.5, oval(38, 170, 7)], [null, 1.8, 'M38 146L38 162M38 178L38 194M14 170L30 170M46 170L62 170'],
    [P_.bone, 3.5, 'M66 64Q66 28 100 26Q134 28 134 64Q134 80 122 86L120 102L80 102L78 86Q66 80 66 64Z'], [P_.ink, 2, oval(84, 64, 10, 11) + oval(116, 64, 10, 11) + 'M100 74L94 86L106 86Z'], [null, 2, 'M80 94L120 94M88 88L88 101M96 88L96 101M104 88L104 101M112 88L112 101']] },
  ogre: { name: 'Ogre', cr: '2', hp: 68, size: 2, c: P_.brown, ac: 11, sp: 40, ab: [19, 8, 16, 5, 7, 7], sv: [], atk: 'Greatclub | +6 | 2d8+4 bludgeoning | 5\nJavelin | +6 | 2d6+4 piercing | 5 or 30/120', art: [
    [P_.brown, 4, 'M152 130L142 22Q160 2 180 16Q190 40 168 132Z'], [P_.grey, 2, 'M146 36L134 30L147 48ZM184 34L197 32L184 46ZM150 62L139 60L151 74ZM178 64L190 66L177 76Z'],
    [P_.skin, 3, 'M62 194L50 240L88 240L96 204L104 204L112 240L150 240L138 194Z'], [P_.skin, 4, 'M46 108Q100 78 154 108Q168 160 146 204Q100 220 54 204Q32 160 46 108Z'], [null, 2, 'M72 136Q82 144 94 138M106 138Q118 144 128 136'], [null, 2.5, oval(100, 172, 3.4)],
    [P_.brown, 3.5, 'M46 184Q100 204 154 184L150 214L132 206L118 220L100 208L82 220L68 206L50 214Z'], [P_.brown, 3, 'M58 100L76 92L134 188L114 194Z'],
    [P_.skin, 4, 'M140 104Q176 112 178 146L156 152Q148 134 132 132Z'], [P_.skin, 3, oval(164, 138, 14)], [P_.skin, 4, 'M58 106Q22 124 20 176L42 180Q48 152 70 142Z'], [P_.skin, 3, oval(31, 184, 14)],
    [P_.skin, 4, 'M66 72Q66 34 100 34Q134 34 134 72Q134 106 100 108Q66 106 66 72Z'], [P_.skin, 3, 'M66 66L50 56L58 82ZM134 66L150 56L142 82Z'], [P_.dark, 3, 'M82 38Q88 12 100 16Q112 12 116 38Q100 32 82 38Z'], [P_.ink, 1, oval(86, 64, 3) + oval(114, 64, 3)], [null, 4, 'M76 55L94 60M124 55L106 60'], [P_.pink, 2.5, 'M92 68Q86 82 100 82Q114 82 108 68'], ['', 2.5, 'M78 90L122 90L119 97L112 96L109 82L104 95L96 95L91 82L88 96L81 97Z']] },
  wolf: { name: 'Wolf', cr: '1/4', hp: 11, c: P_.grey, ac: 12, sp: 40, ab: [14, 15, 12, 3, 12, 6], sv: [], atk: 'Bite (knocks Prone) | +4 | 1d6+2 piercing | 5', art: [
    [P_.dark, 3, 'M58 176L52 238L70 238L78 186ZM134 176L140 238L158 238L152 170Z'], [P_.grey, 3.5, 'M150 134Q180 122 186 84Q200 122 184 152Q172 168 152 164Z'],
    [P_.grey, 4, 'M46 136Q92 112 152 130Q170 154 154 184Q126 180 108 190Q74 200 52 184Q36 162 46 136Z'], [P_.grey, 3, 'M74 180L66 238L86 238L96 184ZM118 180L120 238L140 238L142 178Z'], [null, 2, 'M96 128L104 140L110 128L118 142L124 130L132 142L138 130M70 226L70 234M124 226L124 234'],
    [P_.dark, 3.5, 'M40 96L36 56L60 78ZM76 82L88 46L98 88Z'], [P_.grey, 4, 'M34 92Q60 70 96 84Q112 120 96 156Q82 178 66 172Q36 150 34 92Z'], ['', 3, 'M20 124Q36 110 56 116Q66 130 58 146Q34 152 18 140Z'], [P_.ink, 2, 'M14 124Q24 116 30 126Q24 136 16 134Z'], ['', 2, 'M26 144L30 154L35 145L40 154L45 145'], [P_.gold, 2.5, 'M50 100L68 98L60 108Z'], [P_.ink, 1, oval(59, 102, 2.4)], [null, 3, 'M46 94L68 92']] },
  spider: { name: 'Giant spider', cr: '1', hp: 26, size: 2, c: P_.red, ac: 14, climb: true, ab: [14, 16, 12, 2, 11, 4], sv: [], atk: 'Bite | +5 | 1d8+3 piercing + 2d6 poison | 5', art: [
    [null, 6, 'M76 150Q36 86 14 128L4 234M80 160Q40 124 30 164L24 238M84 168Q54 160 54 192L50 240M124 150Q164 86 186 128L196 234M120 160Q160 124 170 164L176 238M116 168Q146 160 146 192L150 240'],
    [P_.dark, 4, oval(100, 110, 50, 54)], [P_.red, 3, 'M84 84L116 84L103 108L118 134L82 134L97 108Z'], [null, 2, 'M62 84Q70 76 74 66M138 84Q130 76 126 66M54 116Q62 120 64 128M146 116Q138 120 136 128'],
    [P_.dark, 4, oval(100, 178, 34, 28)], [P_.red, 2, oval(88, 172, 6) + oval(112, 172, 6) + oval(77, 164, 3.6) + oval(123, 164, 3.6) + oval(95, 160, 3) + oval(105, 160, 3)], ['', 3, 'M86 194Q82 210 92 220Q96 208 95 198ZM114 194Q118 210 108 220Q104 208 105 198Z']] },
  dragon: { name: 'Young red dragon', cr: '10', hp: 178, size: 2, c: P_.red, ac: 18, sp: 40, fly: 80, climb: true, pb: 4, ini: 4, ab: [23, 10, 21, 14, 11, 19], sv: [1, 4], atk: 'Rend | +10 | 2d6+6 slashing + 1d6 fire | 10', art: [
    [P_.orange, 4, 'M84 132Q46 100 34 26Q14 46 4 90Q16 84 24 96Q28 116 40 116Q46 140 62 140Q66 158 84 158Z'], [null, 2.5, 'M34 26Q30 70 24 96M34 26Q42 80 40 116M34 26Q56 96 62 140'],
    [P_.orange, 4, 'M120 132Q154 100 166 26Q186 46 196 90Q184 84 176 96Q172 116 160 116Q154 140 138 140Q134 158 118 158Z'], [null, 2.5, 'M166 26Q170 70 176 96M166 26Q158 80 160 116M166 26Q144 96 138 140'],
    [P_.red, 4, 'M136 198Q184 208 190 176Q198 214 172 230Q146 240 118 226Z'], [P_.gold, 2.5, 'M190 178L180 160L198 164Z'],
    [P_.red, 3.5, 'M64 190Q46 204 50 234L84 238Q92 214 88 196ZM136 190Q154 204 150 234L116 238Q108 214 112 196Z'], [P_.red, 4, 'M78 92Q54 138 62 194Q78 224 100 224Q122 224 138 194Q146 138 122 92Z'], [P_.gold, 3, 'M86 104Q74 146 82 200Q100 216 118 200Q126 146 114 104Z'], [null, 2, 'M82 126L118 126M79 144L121 144M78 162L122 162M80 180L120 180M84 197L116 197'],
    ['', 2, 'M50 234L46 242L58 238L62 244L70 238L78 244L84 237ZM150 234L154 242L142 238L138 244L130 238L122 244L116 237Z'],
    [P_.bone, 3, 'M78 54Q62 36 66 8Q82 20 90 46ZM122 54Q138 36 134 8Q118 20 110 46Z'], [P_.red, 4, 'M70 62Q80 38 100 40Q120 38 130 62Q134 84 118 92L116 116Q100 126 84 116L82 92Q66 84 70 62Z'], [P_.gold, 2.5, 'M78 66L94 74L82 78ZM122 66L106 74L118 78Z'], [P_.ink, 1, 'M86 69L88 77L90 73ZM114 69L112 77L110 73Z'], [P_.ink, 1, oval(93, 98, 2.6) + oval(107, 98, 2.6)], ['', 2, 'M86 108L90 118L94 110L100 119L106 110L110 118L114 108Z']] },
};

const CARD_W = 256, CARD_H = 320;
const okColor = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : PEN.ink;
function strokesToPath(p) { const q = new Path2D(); for (let i = 0; i + 1 < p.length; i += 2) i ? q.lineTo(+p[i] || 0, +p[i + 1] || 0) : q.moveTo(+p[i] || 0, +p[i + 1] || 0); if (p.length === 2) q.lineTo((+p[0] || 0) + .5, +p[1] || 0); return q; }

// Draw a figure as a cut-out paper sticker. `own` is an array of {c, w, f, p:[x,y,...]} from the sketch pad.
function drawCard(key, own) {
  const cv = document.createElement('canvas'); cv.width = CARD_W; cv.height = CARD_H;
  const x = cv.getContext('2d'); x.scale(1.28, 1.28); x.lineJoin = x.lineCap = 'round';
  x.translate(8, 6); x.scale(.92, .955); // room for the cut edge
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const L = own ? own.slice(0, 400).map(s => [s.f ? okColor(s.c) : null, Math.min(30, Math.max(1, +s.w || 3)), strokesToPath(s.p || []), okColor(s.c)])
    : (FIGS[key] || FIGS.knight).art.map(([f, w, d]) => [f, w, new Path2D(d), PEN.ink]);
  for (const [w, c] of [[21, '#a9abb0'], [17, '#fdfcf7']]) {
    x.strokeStyle = x.fillStyle = c;
    for (const [f, lw, p] of L) { x.lineWidth = lw + w; x.stroke(p); if (own || f !== null) x.fill(p); }
    x.fillRect(58 - w / 6, 236, 84 + w / 3, 14);
  }
  for (const [f, w, p, c] of L) {
    if (f !== null) {
      x.fillStyle = '#fdfcf7'; x.fill(p);
      if (f) {
        x.save(); x.clip(p); x.fillStyle = f; x.globalAlpha = f === PEN.ink ? .9 : .5; x.fill(p);
        x.strokeStyle = f; x.globalAlpha = .55; x.lineWidth = 2.6;
        for (let i = -250; i < 260; i += 4.4) { x.beginPath(); x.moveTo(i + rnd() * 3, 252); x.quadraticCurveTo(i + 70 + rnd() * 5, 130, i + 170 + rnd() * 3, -4); x.stroke(); }
        x.restore();
      }
    }
    x.strokeStyle = own ? c : PEN.ink;
    for (const [a, j, k] of own ? [[1, 0, 1.6]] : [[.9, 0, 1], [.5, 1.3, .7]]) {
      x.save(); x.globalAlpha = a; x.translate((rnd() - .5) * 2 * j, (rnd() - .5) * 2 * j); x.lineWidth = w * k; x.stroke(p); x.restore();
    }
  }
  // Paper tooth showing through the pigment.
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#fdfcf7'; x.globalAlpha = .33;
  for (let i = 0; i < 1500; i++) x.fillRect(rnd() * 216 - 8, rnd() * 262 - 6, 1.1 + rnd(), 1.1 + rnd());
  return cv;
}
