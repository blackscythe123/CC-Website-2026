/** Public, credential-free stylesheet consumed inside the Giscus iframe. */
export const marginNotesTheme = `
main {
 color-scheme:light;
 --color-fg-default:#213d33;--color-fg-muted:#657266;--color-fg-subtle:#748074;
 --color-canvas-default:transparent;--color-canvas-overlay:#fff8e9;--color-canvas-inset:#f5ebd8;--color-canvas-subtle:#faf2e2;
 --color-border-default:#cfbea1;--color-border-muted:#e2d4bb;--color-neutral-muted:#b8aa8d26;
 --color-accent-fg:#9c3c65;--color-accent-emphasis:#315e47;--color-accent-muted:#e9b2c577;--color-accent-subtle:#f6dce5;
 --color-success-fg:#456c43;--color-attention-fg:#82622e;--color-attention-muted:#c7a56355;--color-attention-subtle:#faf0c9;
 --color-danger-fg:#ad343b;--color-danger-muted:#e8adb355;--color-danger-subtle:#fce5e3;
 --color-btn-text:#294b3a;--color-btn-bg:#faf0dc;--color-btn-border:#bfa987;--color-btn-shadow:0 2px 0 #a18c6822;
 --color-btn-inset-shadow:inset 0 1px #fff9eb;--color-btn-hover-bg:#eee2cb;--color-btn-hover-border:#9b8462;
 --color-btn-active-bg:#e7d6ba;--color-btn-active-border:#9b8462;--color-btn-selected-bg:#eadac1;
 --color-btn-primary-text:#fff5df;--color-btn-primary-bg:#214b37;--color-btn-primary-border:#214b37;
 --color-btn-primary-shadow:0 2px 0 #14312233;--color-btn-primary-inset-shadow:inset 0 1px #ffffff18;
 --color-btn-primary-hover-bg:#346047;--color-btn-primary-hover-border:#214b37;--color-btn-primary-selected-bg:#173c2a;
 --color-btn-primary-selected-shadow:none;--color-btn-primary-disabled-text:#fff5df;--color-btn-primary-disabled-bg:#819883;--color-btn-primary-disabled-border:#819883;
 --color-action-list-item-default-hover-bg:#e5d7bb66;--color-segmented-control-bg:#eee1c9;
 --color-segmented-control-button-bg:#fff8e9;--color-segmented-control-button-selected-border:#b69d77;
 --color-primer-shadow-inset:inset 0 1px 2px #7d684719;--color-social-reaction-bg-hover:#eddec3;--color-social-reaction-bg-reacted-hover:#f0ccd9;
 --color-prettylights-syntax-comment:#6c7967;--color-prettylights-syntax-constant:#276779;--color-prettylights-syntax-entity:#875170;
 --color-prettylights-syntax-storage-modifier-import:#294b3a;--color-prettylights-syntax-entity-tag:#456c43;--color-prettylights-syntax-keyword:#9c3c65;
 --color-prettylights-syntax-string:#37674e;--color-prettylights-syntax-variable:#8d5a2f;
 font-family:ui-monospace,SFMono-Regular,Consolas,monospace;
}
.gsc-main{color:#213d33;font-size:14px}
.gsc-comment{background:#fff9edb8;border:1px solid #d7c6a7;border-radius:3px 10px 3px 3px;box-shadow:2px 3px 0 #b9a5821c;margin-bottom:18px}
.gsc-comment-header{background:#f3e9d5;border-bottom:1px solid #d7c6a7;border-radius:3px 10px 0 0}
.gsc-comment-author-avatar img,.gsc-reply-author-avatar img{border-radius:50%;border:1px solid #b2b99a}
.gsc-comment-content,.gsc-reply-content,.gsc-comment-content .markdown,.gsc-reply-content .markdown{font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.65;color:#213d33}
.gsc-comment-content .markdown pre,.gsc-comment-content .markdown code,.gsc-reply-content .markdown code{font-family:ui-monospace,Consolas,monospace;font-size:13px}
.gsc-replies{border-left:2px solid #9aa978;margin-left:24px;padding-left:18px;background:transparent}
.gsc-reply{border-bottom:1px solid #dacdb4;padding-block:12px}
.gsc-reply:last-child{border-bottom:0}
.gsc-reply-box{background:transparent}
.gsc-comment-box{border:1px solid #bcaa8a;border-radius:4px;background:#fff9ed;box-shadow:2px 3px 0 #bcaa8a22}
.gsc-comment-box-tabs{border-bottom:1px solid #d8c8ac;background:#f2e5cd}
.gsc-comment-box-textarea{background:repeating-linear-gradient(transparent 0 29px,#c4b79e26 29px 30px),#fff9ed;color:#213d33;font-family:ui-monospace,Consolas,monospace;line-height:30px;border-color:#d3c2a5;min-height:130px}
.gsc-comment-box-buttons button,.gsc-comment-box-buttons a{border-radius:3px}
.gsc-header{border-bottom:1px solid #cbb998;padding-bottom:14px;margin-bottom:18px}
.gsc-reactions{color:#657266}
a{color:#914065}button:focus-visible,a:focus-visible,textarea:focus-visible{outline:3px solid #ce6a94;outline-offset:3px}
@media(max-width:600px){.gsc-main{font-size:12px}.gsc-replies{margin-left:10px;padding-left:10px}.gsc-comment-content,.gsc-reply-content,.gsc-comment-content .markdown,.gsc-reply-content .markdown{font-size:16px}.gsc-comment-box-textarea{font-size:16px}}
`;

export function commentsThemeResponse() {
 return new Response(marginNotesTheme, {headers:{'Content-Type':'text/css; charset=utf-8','Access-Control-Allow-Origin':'https://giscus.app','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'}});
}
