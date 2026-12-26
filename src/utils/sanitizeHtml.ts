const BLOCKED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'svg',
  'math',
  'link',
  'meta',
  'base',
  'template',
  'noscript',
]);

const SAFE_URL_PROTOCOLS = /^(https?:|mailto:|tel:|\/|#)/i;

/**
 * Sanitizes rich HTML before rendering with dangerouslySetInnerHTML.
 * Strips executable elements, inline event handlers, and unsafe URI schemes.
 */
export function sanitizeHtml(dirtyHtml: string): string {
  if (!dirtyHtml || typeof dirtyHtml !== 'string') return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(dirtyHtml, 'text/html');

  const removeSubtree: Element[] = [];
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
  let current = walker.nextNode() as Element | null;

  while (current) {
    const tag = current.tagName.toLowerCase();
    if (BLOCKED_TAGS.has(tag)) {
      removeSubtree.push(current);
    } else {
      for (const attr of Array.from(current.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim();

        if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') {
          current.removeAttribute(attr.name);
          continue;
        }

        if (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action') {
          const normalized = Array.from(val)
            .filter((ch) => {
              const code = ch.charCodeAt(0);
              return code > 31 && code !== 127 && !/\s/.test(ch);
            })
            .join('')
            .toLowerCase();
          if (
            normalized &&
            !SAFE_URL_PROTOCOLS.test(normalized) &&
            !normalized.startsWith('data:image/')
          ) {
            current.removeAttribute(attr.name);
          }
        }
      }

      if (tag === 'a' && current.getAttribute('target') === '_blank') {
        current.setAttribute('rel', 'noopener noreferrer');
      }
    }
    current = walker.nextNode() as Element | null;
  }

  for (const el of removeSubtree) {
    el.remove();
  }

  return doc.body.innerHTML;
}
