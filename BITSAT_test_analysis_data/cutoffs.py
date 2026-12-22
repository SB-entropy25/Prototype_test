"""Official BITSAT closing scores out of 390, one column per admission year. A dash means the programme was not on that year's list.
   Source: BITS Pilani admissions page, "BITSAT Cut Off Scores", read on 22 December 2026
   https://admissions.bits-pilani.ac.in/FD/BITSAT_cutOffs.html
   BITSAT 2023 = admission year 2023-24, and so on. Add a year: add a column here, nothing else."""
YEARS = (2023, 2024, 2025, 2026)
SOURCE = 'https://admissions.bits-pilani.ac.in/FD/BITSAT_cutOffs.html'
TABLE = """
PIL-CS|Pilani|B.E. Computer Science|CS|331 327 304 308
PIL-MNC|Pilani|B.E. Mathematics & Computing|MnC|- 318 295 299
PIL-ECE|Pilani|B.E. Electronics & Communication|ECE|296 314 285 289
PIL-EEE|Pilani|B.E. Electrical & Electronics|EEE|272 292 260 266
PIL-ENI|Pilani|B.E. Electronics & Instrumentation|ENI|266 282 250 261
PIL-MECH|Pilani|B.E. Mechanical|Mech|244 266 235 239
PIL-CHEM|Pilani|B.E. Chemical|Chemical|224 247 210 226
PIL-MANU|Pilani|B.E. Manufacturing|Manuf|220 243 211 226
PIL-CIVIL|Pilani|B.E. Civil|Civil|213 238 206 222
PIL-ENV|Pilani|B.E. Environmental & Sustainability|Env|- - 203 213
PIL-PHE|Pilani|B.E. Pharmaceutical Engg.|Pharm Engg|- - - 211
PIL-ECO|Pilani|M.Sc. Economics|Eco|257 271 251 256
PIL-SEMI|Pilani|M.Sc. Semiconductor & Nanoscience|Semicon|- - 239 246
PIL-MATH|Pilani|M.Sc. Mathematics|M.Sc. Maths|236 256 229 241
PIL-PHY|Pilani|M.Sc. Physics|M.Sc. Physics|235 254 223 235
PIL-MCH|Pilani|M.Sc. Chemistry|M.Sc. Chem|213 241 212 227
PIL-BIO|Pilani|M.Sc. Biological Sciences|M.Sc. Bio|212 236 208 218
PIL-PHARM|Pilani|B.Pharm|B.Pharm|153 165 168 200
GOA-CS|Goa|B.E. Computer Science|CS|295 301 274 274
GOA-MNC|Goa|B.E. Mathematics & Computing|MnC|- 295 268 270
GOA-ENC|Goa|B.E. Electronics & Computer|ENC|- - 262 266
GOA-ECE|Goa|B.E. Electronics & Communication|ECE|267 287 255 261
GOA-EEE|Goa|B.E. Electrical & Electronics|EEE|252 278 243 253
GOA-ENI|Goa|B.E. Electronics & Instrumentation|ENI|244 270 234 250
GOA-MECH|Goa|B.E. Mechanical|Mech|223 254 223 233
GOA-CHEM|Goa|B.E. Chemical|Chemical|209 239 206 223
GOA-ENV|Goa|B.E. Environmental & Sustainability|Env|- - 189 210
GOA-ECO|Goa|M.Sc. Economics|Eco|239 263 237 246
GOA-SEMI|Goa|M.Sc. Semiconductor & Nanoscience|Semicon|- - 225 241
GOA-MATH|Goa|M.Sc. Mathematics|M.Sc. Maths|221 249 216 233
GOA-PHY|Goa|M.Sc. Physics|M.Sc. Physics|222 248 212 231
GOA-MCH|Goa|M.Sc. Chemistry|M.Sc. Chem|205 236 205 223
GOA-BIO|Goa|M.Sc. Biological Sciences|M.Sc. Bio|204 234 203 217
HYD-CS|Hyderabad|B.E. Computer Science|CS|284 298 270 272
HYD-MNC|Hyderabad|B.E. Mathematics & Computing|MnC|- 293 266 268
HYD-ECE|Hyderabad|B.E. Electronics & Communication|ECE|265 284 256 261
HYD-EEE|Hyderabad|B.E. Electrical & Electronics|EEE|251 275 239 251
HYD-ENI|Hyderabad|B.E. Electronics & Instrumentation|ENI|244 270 232 249
HYD-MECH|Hyderabad|B.E. Mechanical|Mech|218 251 214 228
HYD-CHEM|Hyderabad|B.E. Chemical|Chemical|207 238 205 223
HYD-CIVIL|Hyderabad|B.E. Civil|Civil|204 235 203 220
HYD-ENV|Hyderabad|B.E. Environmental & Sustainability|Env|- - 181 208
HYD-PHE|Hyderabad|B.E. Pharmaceutical Engg.|Pharm Engg|- - - 205
HYD-ECO|Hyderabad|M.Sc. Economics|Eco|236 261 231 244
HYD-SEMI|Hyderabad|M.Sc. Semiconductor & Nanoscience|Semicon|- - 225 241
HYD-MATH|Hyderabad|M.Sc. Mathematics|M.Sc. Maths|219 247 212 230
HYD-PHY|Hyderabad|M.Sc. Physics|M.Sc. Physics|219 245 209 229
HYD-MCH|Hyderabad|M.Sc. Chemistry|M.Sc. Chem|205 235 203 223
HYD-BIO|Hyderabad|M.Sc. Biological Sciences|M.Sc. Bio|204 234 203 217
HYD-PHARM|Hyderabad|B.Pharm|B.Pharm|135 161 151 200
"""
PROGRAMMES = []      # (code, campus, programme, short, {year: cutoff})
for line in TABLE.strip().split('\n'):
    code, campus, name, short, nums = line.split('|')
    PROGRAMMES.append((code, campus, name, short, {y: int(n) for y, n in zip(YEARS, nums.split()) if n != '-'}))


def is_be(p): return p[2].startswith('B.E.')
def ladder(year):
    """B.E. cutoffs of that year, lowest first: [(cutoff, code)]. The page predicts from the same ladder."""
    return sorted((p[4][year], -i, p[0]) for i, p in enumerate(PROGRAMMES) if is_be(p) and year in p[4])
