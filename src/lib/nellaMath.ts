/**
 * Safe, zero-eval math expression, percentage, and linear/quadratic equation solver for Nella.
 */

export interface MathAnswer {
  text: string
}

function formatNum(n: number): string {
  if (!Number.isFinite(n)) return String(n)
  if (Math.abs(n - Math.round(n)) < 1e-10) return String(Math.round(n))
  return Number(n.toFixed(6)).toString()
}

function tokenize(expr: string): string[] | null {
  const tokens: string[] = []
  let i = 0
  while (i < expr.length) {
    const ch = expr[i]
    if (/\s/.test(ch)) {
      i += 1
      continue
    }
    if (/[0-9.]/.test(ch)) {
      let num = ''
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        num += expr[i]
        i += 1
      }
      if (!/^\d*\.?\d+$/.test(num)) return null
      tokens.push(num)
      continue
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = ''
      while (i < expr.length && /[a-zA-Z]/.test(expr[i])) {
        id += expr[i]
        i += 1
      }
      tokens.push(id.toLowerCase())
      continue
    }
    if ('+-*/^()%'.includes(ch)) {
      tokens.push(ch)
      i += 1
      continue
    }
    return null
  }
  return tokens
}

function evaluateExpression(raw: string): number | null {
  const normalized = raw
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('−', '-')
    .replaceAll('π', 'pi')
    .replaceAll('√', 'sqrt')
    .replace(/(\d)(pi|sqrt|sin|cos|tan|log|ln|\()/gi, '$1*$2')
    .replace(/\)(\d|\()/g, ')*$1')

  const tokens = tokenize(normalized)
  if (!tokens || tokens.length === 0) return null

  let pos = 0
  const peek = () => tokens[pos]
  const consume = () => tokens[pos++]

  function parsePrimary(): number {
    const tok = peek()
    if (tok === undefined) throw new Error('Unexpected end')

    if (tok === '+') {
      consume()
      return parsePrimary()
    }
    if (tok === '-') {
      consume()
      return -parsePrimary()
    }
    if (tok === '(') {
      consume()
      const val = parseAddSub()
      if (consume() !== ')') throw new Error('Unmatched paren')
      return val
    }
    if (tok === 'pi') {
      consume()
      return Math.PI
    }
    if (tok === 'e') {
      consume()
      return Math.E
    }
    if (['sqrt', 'cbrt', 'abs', 'sin', 'cos', 'tan', 'log', 'ln'].includes(tok)) {
      const fn = consume()
      const hasParen = peek() === '('
      if (hasParen) consume()
      const arg = hasParen ? parseAddSub() : parsePower()
      if (hasParen && consume() !== ')') throw new Error('Unmatched paren')
      if (fn === 'sqrt') return Math.sqrt(arg)
      if (fn === 'cbrt') return Math.cbrt(arg)
      if (fn === 'abs') return Math.abs(arg)
      if (fn === 'sin') return Math.sin((arg * Math.PI) / 180)
      if (fn === 'cos') return Math.cos((arg * Math.PI) / 180)
      if (fn === 'tan') return Math.tan((arg * Math.PI) / 180)
      if (fn === 'log') return Math.log10(arg)
      if (fn === 'ln') return Math.log(arg)
    }

    const num = Number(consume())
    if (!Number.isFinite(num)) throw new Error('Invalid number')
    return num
  }

  function parsePower(): number {
    const base = parsePrimary()
    if (peek() === '^') {
      consume()
      const exp = parsePower()
      return base ** exp
    }
    if (peek() === '%') {
      consume()
      return base / 100
    }
    return base
  }

  function parseMulDiv(): number {
    let left = parsePower()
    while (peek() === '*' || peek() === '/') {
      const op = consume()
      const right = parsePower()
      if (op === '*') left *= right
      else {
        if (right === 0) throw new Error('Divide by zero')
        left /= right
      }
    }
    return left
  }

  function parseAddSub(): number {
    let left = parseMulDiv()
    while (peek() === '+' || peek() === '-') {
      const op = consume()
      const right = parseMulDiv()
      left = op === '+' ? left + right : left - right
    }
    return left
  }

  try {
    const value = parseAddSub()
    if (pos !== tokens.length || !Number.isFinite(value)) return null
    return value
  } catch {
    return null
  }
}

/**
 * Evaluates a polynomial side (degree <= 2) in variable `x` by sampling coefficients.
 */
function parsePolyCoefficients(side: string, variable: string): [number, number, number] | null {
  const prepared = side
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('−', '-')
    .replace(new RegExp(`(\\d)(${variable})`, 'gi'), '$1*$2')
    .replace(new RegExp(`(${variable})(\\d)`, 'gi'), '$1*$2')
    .replace(new RegExp(`\\b${variable}\\b`, 'gi'), '(X)')

  const evalAt = (val: number) => evaluateExpression(prepared.replaceAll('X', `(${val})`))
  const f0 = evalAt(0)
  const f1 = evalAt(1)
  const fm1 = evalAt(-1)
  if (f0 === null || f1 === null || fm1 === null) return null

  const c = f0
  const a = (f1 + fm1 - 2 * c) / 2
  const b = (f1 - fm1) / 2

  // Verify it's actually degree <= 2 using x = 2
  const f2 = evalAt(2)
  if (f2 === null || Math.abs(f2 - (a * 4 + b * 2 + c)) > 1e-6) return null
  return [a, b, c]
}

function solveEquation(raw: string, useHi: boolean): MathAnswer | null {
  const cleaned = raw
    .replace(/^(solve|find\s+\w+|calculate|what is|equation|हल करें|समीकरण|बताओ)[:\s]*/i, '')
    .replace(/[?।]+$/g, '')
    .trim()

  const parts = cleaned.split('=')
  if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return null

  const varMatch = cleaned.match(/[a-zA-Z]/)
  const variable = varMatch ? varMatch[0].toLowerCase() : null
  if (!variable || ['sin', 'cos', 'tan', 'log'].some((fn) => cleaned.toLowerCase().includes(fn))) {
    return null
  }

  const left = parsePolyCoefficients(parts[0], variable)
  const right = parsePolyCoefficients(parts[1], variable)
  if (!left || !right) return null

  const a = left[0] - right[0]
  const b = left[1] - right[1]
  const c = left[2] - right[2]

  // Linear equation: bx + c = 0
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) < 1e-9) {
      return {
        text:
          Math.abs(c) < 1e-9
            ? useHi
              ? `यह समीकरण हर ${variable} के लिए सत्य है (अनंत हल)।`
              : `This equation is true for every value of ${variable} (infinite solutions).`
            : useHi
              ? `इस समीकरण का कोई हल नहीं है।`
              : `This equation has no solution.`,
      }
    }
    const sol = -c / b
    return {
      text: useHi
        ? `हल (${cleaned}):\n${formatNum(b)}${variable} = ${formatNum(-c)}\n${variable} = ${formatNum(sol)}`
        : `Solution for ${cleaned}:\n${formatNum(b)}${variable} = ${formatNum(-c)}\n${variable} = ${formatNum(sol)}`,
    }
  }

  // Quadratic equation: ax^2 + bx + c = 0
  const disc = b * b - 4 * a * c
  if (disc < -1e-9) {
    const real = -b / (2 * a)
    const imag = Math.sqrt(-disc) / (2 * a)
    return {
      text: useHi
        ? `हल (${cleaned}):\nविविक्तकर (D) = ${formatNum(disc)} < 0 (काल्पनिक मूल)\n${variable} = ${formatNum(real)} ± ${formatNum(Math.abs(imag))}i`
        : `Solution for ${cleaned}:\nDiscriminant (D) = ${formatNum(disc)} < 0 (complex roots)\n${variable} = ${formatNum(real)} ± ${formatNum(Math.abs(imag))}i`,
    }
  }
  if (Math.abs(disc) < 1e-9) {
    const root = -b / (2 * a)
    return {
      text: useHi
        ? `हल (${cleaned}):\nD = 0 (समान मूल)\n${variable} = ${formatNum(root)}`
        : `Solution for ${cleaned}:\nD = 0 (one repeated root)\n${variable} = ${formatNum(root)}`,
    }
  }

  const sqrtD = Math.sqrt(disc)
  const r1 = (-b + sqrtD) / (2 * a)
  const r2 = (-b - sqrtD) / (2 * a)
  return {
    text: useHi
      ? `हल (${cleaned}):\nD = ${formatNum(disc)}\n${variable}₁ = ${formatNum(r1)},  ${variable}₂ = ${formatNum(r2)}`
      : `Solution for ${cleaned}:\nD = ${formatNum(disc)}\n${variable}₁ = ${formatNum(r1)},  ${variable}₂ = ${formatNum(r2)}`,
  }
}

function solvePercentage(raw: string, useHi: boolean): MathAnswer | null {
  // English: "15% of 2500"
  const enMatch = raw.match(/(-?\d+(?:\.\d+)?)\s*%\s*(?:of)\s*(-?\d+(?:\.\d+)?)/i)
  if (enMatch) {
    const pct = Number(enMatch[1])
    const base = Number(enMatch[2])
    const result = (pct / 100) * base
    return {
      text: useHi
        ? `${formatNum(base)} का ${formatNum(pct)}% = ${formatNum(result)}`
        : `${formatNum(pct)}% of ${formatNum(base)} = ${formatNum(result)}`,
    }
  }
  // Hindi: "2500 का 15%"
  const hiMatch = raw.match(/(-?\d+(?:\.\d+)?)\s*का\s*(-?\d+(?:\.\d+)?)\s*%/i)
  if (hiMatch) {
    const base = Number(hiMatch[1])
    const pct = Number(hiMatch[2])
    const result = (pct / 100) * base
    return {
      text: `${formatNum(base)} का ${formatNum(pct)}% = ${formatNum(result)}`,
    }
  }
  return null
}

function solveUnitConversion(raw: string, useHi: boolean): MathAnswer | null {
  const m = raw.match(/(-?\d+(?:\.\d+)?)\s*(km|m|cm|mile|miles|mi|kg|g|lb|acre|bigha|sqft|c|f)\s+(?:to|in|into|में)\s+(km|m|cm|mile|miles|mi|kg|g|lb|acre|bigha|sqft|c|f)\b/i)
  if (!m) return null
  const val = Number(m[1])
  const from = m[2].toLowerCase().replace('miles', 'mile').replace('mi', 'mile')
  const to = m[3].toLowerCase().replace('miles', 'mile').replace('mi', 'mile')

  const lengthToM: Record<string, number> = { km: 1000, m: 1, cm: 0.01, mile: 1609.344 }
  const massToKg: Record<string, number> = { kg: 1, g: 0.001, lb: 0.45359237 }
  const areaToSqft: Record<string, number> = { sqft: 1, acre: 43560, bigha: 27225 } // UP standard pukka bigha ≈ 27,225 sq ft

  let converted: number | null = null
  if (from in lengthToM && to in lengthToM) {
    converted = (val * lengthToM[from]) / lengthToM[to]
  } else if (from in massToKg && to in massToKg) {
    converted = (val * massToKg[from]) / massToKg[to]
  } else if (from in areaToSqft && to in areaToSqft) {
    converted = (val * areaToSqft[from]) / areaToSqft[to]
  } else if (from === 'c' && to === 'f') {
    converted = (val * 9) / 5 + 32
  } else if (from === 'f' && to === 'c') {
    converted = ((val - 32) * 5) / 9
  }

  if (converted === null) return null
  return {
    text: useHi
      ? `${formatNum(val)} ${from} = ${formatNum(converted)} ${to}`
      : `${formatNum(val)} ${from} = ${formatNum(converted)} ${to}`,
  }
}

export function trySolveMath(query: string, useHi: boolean): MathAnswer | null {
  const trimmed = query.trim()

  const pct = solvePercentage(trimmed, useHi)
  if (pct) return pct

  const unit = solveUnitConversion(trimmed, useHi)
  if (unit) return unit

  if (trimmed.includes('=')) {
    const eq = solveEquation(trimmed, useHi)
    if (eq) return eq
  }

  // Strip natural-language wrappers like "what is 25*4" or "calculate sqrt(144)"
  const exprCandidate = trimmed
    .replace(/^(what is|what's|calculate|calc|compute|evaluate|solve|find|kitna hota hai|बताओ|हल करो|मान निकालो)\s+/i, '')
    .replace(/[?।=]+$/g, '')
    .replace(/\s+(kitna hota hai|kya hoga|कितना होता है|क्या होगा)\s*$/i, '')
    .trim()

  const looksLikeMath =
    /[0-9]/.test(exprCandidate) &&
    (/[+\-*/^×÷√]/.test(exprCandidate) || /\b(sqrt|cbrt|abs|sin|cos|tan|log|ln|pi)\b/i.test(exprCandidate)) &&
    /^[0-9a-zA-Z+\-*/^().%\s×÷−π√]+$/.test(exprCandidate)

  if (!looksLikeMath) return null

  const value = evaluateExpression(exprCandidate)
  if (value === null) return null

  return {
    text: useHi
      ? `गणना का उत्तर:\n${exprCandidate} = ${formatNum(value)}`
      : `Answer:\n${exprCandidate} = ${formatNum(value)}`,
  }
}
