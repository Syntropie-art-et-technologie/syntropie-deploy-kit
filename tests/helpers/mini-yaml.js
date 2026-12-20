'use strict';

/**
 * Parseur YAML minimal, bibliothèque standard uniquement.
 * Couvre le sous-ensemble utilisé par les manifests du dépôt :
 * mappings par indentation, listes par tirets, scalaires (chaînes,
 * nombres, booléens), commentaires en fin de ligne et lignes vides.
 * Les tests de structure valident les champs requis des manifests et du
 * compose avec ce parseur ; les fichiers du dépôt restent dans ce
 * sous-ensemble par construction.
 */

function parseScalar(raw) {
  const v = raw.trim();
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v === 'null' || v === '~') return null;
  if (/^-?\d+$/.test(v)) return Number(v);
  if (/^-?\d+\.\d+$/.test(v)) return Number(v);
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  return v;
}

function stripComment(line) {
  // Les manifests du dépôt emploient des commentaires sur ligne pleine ou
  // après une valeur sans dièse dans les scalaires.
  const idx = line.indexOf(' #');
  return (idx >= 0 ? line.slice(0, idx) : line).replace(/\s+$/, '');
}

function tokenize(text) {
  return text
    .split('\n')
    .map((l) => stripComment(l))
    .filter((l) => l.trim().length > 0 && !l.trim().startsWith('#'))
    .map((l) => ({ indent: l.length - l.trimStart().length, content: l.trim() }));
}

function parseBlock(lines, start, indent) {
  let i = start;
  const isList = lines[i] && lines[i].indent === indent && lines[i].content.startsWith('-');
  const container = isList ? [] : {};
  while (i < lines.length) {
    const line = lines[i];
    if (line.indent < indent) break;
    if (line.indent > indent) throw new Error(`Indentation inattendue : ${line.content}`);
    if (isList) {
      if (!line.content.startsWith('-')) break;
      const rest = line.content.slice(1).trim();
      if (rest === '') {
        const [value, next] = parseBlock(lines, i + 1, lines[i + 1] ? lines[i + 1].indent : indent + 2);
        container.push(value);
        i = next;
      } else if (/^[^:]+:(\s|$)/.test(rest) && !rest.startsWith('"')) {
        // Élément de liste qui ouvre un mapping : réinjecter la ligne
        // comme première ligne du mapping, à l'indentation du contenu.
        const virtual = { indent: indent + 2, content: rest };
        const sub = [virtual, ...lines.slice(i + 1).filter((l) => l.indent > indent)];
        const consumed = sub.length - 1;
        const [value] = parseBlock(sub, 0, indent + 2);
        container.push(value);
        i = i + 1 + consumedWhile(lines, i + 1, indent);
        void consumed;
      } else {
        container.push(parseScalar(rest));
        i += 1;
      }
    } else {
      const m = line.content.match(/^([^:]+):\s*(.*)$/);
      if (!m) throw new Error(`Ligne YAML non reconnue : ${line.content}`);
      const key = m[1].trim();
      const rest = m[2];
      if (rest === '') {
        if (i + 1 < lines.length && lines[i + 1].indent > indent) {
          const [value, next] = parseBlock(lines, i + 1, lines[i + 1].indent);
          container[key] = value;
          i = next;
        } else {
          container[key] = null;
          i += 1;
        }
      } else {
        container[key] = parseScalar(rest);
        i += 1;
      }
    }
  }
  return [container, i];
}

function consumedWhile(lines, start, parentIndent) {
  let n = 0;
  while (start + n < lines.length && lines[start + n].indent > parentIndent) n += 1;
  return n;
}

function parseYaml(text) {
  const lines = tokenize(text);
  if (lines.length === 0) return null;
  const [value] = parseBlock(lines, 0, lines[0].indent);
  return value;
}

module.exports = { parseYaml };
