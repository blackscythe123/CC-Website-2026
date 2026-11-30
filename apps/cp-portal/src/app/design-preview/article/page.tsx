import {notFound} from 'next/navigation';
import Article from '@coding-club/scrapbook-ui/Article';
import Comments from '@coding-club/content-render/comments';
import {commentTerm} from '@coding-club/content-render';
import {getCommentsConfig} from '@/lib/tracks';
export const metadata={title:'Blog styling preview',robots:{index:false,follow:false}};
export default function Preview(){
 if(process.env.NODE_ENV!=='development')notFound();
 return <><p style={{maxWidth:920,margin:'16px auto',padding:'0 20px',font:'12px monospace'}}>DESIGN PREVIEW · Sample article, not published content</p><Article kicker="AI / ML" before={<a href="/">← Back to blogs</a>} post={{title:'Small ideas. Real-world intelligence.',author:'Author name',date:'2026-11-30',summary:'A practical guide to building your first useful AI project.',tags:['machine-learning','getting-started'],readMinutes:6,contentHtml:'<h2>Start with a question</h2><p>A useful AI project begins with a simple question. Start with something you are curious about, and build the smallest version you can finish.</p><h2>Build the smallest version</h2><p>Use a small dataset, a straightforward model and a clear goal. Learn quickly, see real results and create a foundation you can improve.</p><pre><code>model.fit(X_train, y_train)\nprint(model.score(X_test, y_test))</code></pre><blockquote><p>Build something small enough to finish.</p></blockquote><h3>Keep learning</h3><ul><li>Make a baseline.</li><li>Measure the result.</li><li>Share what you learned.</li></ul>'}}><Comments config={getCommentsConfig()} term={commentTerm('track','competitive-programming','dsa-starter-sheet')}/></Article></>;
}
