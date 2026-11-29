// The text to copy from a code block: the code itself, never the Copy button's own label.
export function codeTextToCopy(pre:Element):string{
 const clone=pre.cloneNode(true) as Element;
 for(const b of Array.from(clone.querySelectorAll('.ccp-copy-code')))b.remove();
 return (clone.querySelector('code')||clone).textContent||'';
}
