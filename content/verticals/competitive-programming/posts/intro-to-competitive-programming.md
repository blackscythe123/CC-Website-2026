---
title: Intro to Competitive Programming
date: '2026-12-17'
author: Praveenpk2112
authorUsername: Praveenpk2112
authorAvatar: 'https://github.com/Praveenpk2112.png'
summary: ''
targetPortals:
  - main-portal
  - cp-portal
vertical: competitive-programming
coverImage: /uploads/1797527403380-0aa03fe05673673cf1f45db2340b5096.jpg
tags:
  - competitive-programming
isWipDraft: true
---
# Competitive Programming & DSA: the starter guide

Learn the topics in order, practise daily, and read your failed submissions like lab results. Nobody gets good by reading about it, including you, including right now.

## 1. DSA vs CP

### DSA: the subject
Data structures (array, stack, queue, tree, graph, hash map) and algorithms (sorting, searching, traversal, DP). Used in coursework, interviews and almost all of CS.

### CP: the sport
Solve a problem under strict time and memory limits. A judge runs your code on hidden tests and scores correctness and speed, often live against a clock.

### DSA prep
- **Goal**: Concepts, interviews
- **Feedback**: Your own tests
- **Best sheet**: Striver A2Z

### Competitive programming
- **Goal**: Speed, tricky problems, contests
- **Feedback**: Instant verdict from a judge
- **Best sheet**: CP-31, CSES, Codeforces

You can learn DSA without a single contest. CP just teaches it faster because wrong or slow code gets punished immediately.

### Ground rules
- One language. Switching monthly resets your progress.
- Basics before topics: no comfort with loops, no hope with graphs.
- Attempt first, read solutions after a real try.
- Short daily sessions beat weekend marathons.
- Understand *why* it works, not just that it passed.

### Habits that pay off
- Keep an "unsolved" list; retry in 1–2 weeks.
- Don't compare ratings; backgrounds differ.
- Read constraints and samples: they are part of the statement.
- Log every mistake type (overflow, off-by-one, wrong greedy).

## 2. Setup

- **C++** (speed: fastest): Default for CP. STL gives vector, set, map, sort, priority_queue. Most editorials use it.
- **Java** (speed: fast): Usable; more verbose.
- **Python** (speed: slow): Fine for learning and easy problems; TLE on large input.

Install a compiler and editor, then learn to compile and run with keyboard and file input *before anything else*.

```cpp
#include <bits/stdc++.h>   // GCC only; else include headers individually
using namespace std;
int main() {
    ios::sync_with_stdio(false);   // faster I/O
    cin.tie(nullptr);
    int n; cin >> n;
    vector<long long> a(n);
    for (auto &x : a) cin >> x;
    // solve here
    cout << "answer" << '\n';    // '\n', not endl (endl flushes = slow)
}
```

> **Overflow trap:** `int` holds up to ≈ 2×10⁹. Sums and products of large values need `long long` (≈ 9×10¹⁸). Overflow gives a wrong answer with no error message.

> **Slow input trap:** Reading 10⁶ numbers without the two I/O lines above can TLE by itself.

## 3. Roadmap

Order is a guide. Mix topics once comfortable.

![image (1)](/uploads/1797527399554-1797526528828-image-1.webp)

### Step 1: Programming foundations
- I/O, data types, conditions, loops, functions, basic recursion.
- `int` vs `long long`.
- Drills: sum 1..n, primality check, reverse digits, GCD.
- **Exit test:** Codeforces 800-rated problems feel routine.

### Step 2: Arrays, strings, complexity
- vectors, 2D arrays, frequency arrays, string ops.
- Big-O: how operations grow with n.
- Always compare your idea's complexity to the constraints (list below).

### Step 3: Searching & sorting
- Sort with custom comparator, binary search, two pointers, prefix sums.
- STL: set, map, priority_queue, stack, queue.
- Binary search also finds the min/max *answer* satisfying a condition.

### Step 4: Graphs & greedy
- Adjacency list, BFS, DFS, connected components, unweighted shortest path.
- Then trees, DSU, Dijkstra.
- Greedy: you must be able to *prove* it. If not, stress-test against brute force.

### Step 5: Dynamic programming
- Recursion → memoisation → iterative table.
- Fibonacci, stairs, knapsack, coin change, LIS, LCS, grid paths.
- First write in words what `dp[i]` means. Most bugs start here.

### Later: After the five
- Number theory: gcd, modular arithmetic, sieve.
- Bitmasks, segment tree, Fenwick tree.
- MST, topological sort.

*Don't rush these.*

## 4. Complexity cheat-sheet

A judge handles roughly **10⁸ simple operations per second**. Read max n, then pick what you can afford.

- **n ≤ 10:** O(n!). Permutation brute force.
- **n ≤ 20:** O(2ⁿ). Subset / bitmask brute force.
- **n ≤ 500:** O(n³). Triple loops, Floyd–Warshall.
- **n ≤ 5,000:** O(n²). Pair loops, simple 2D DP.
- **n = 10⁵–10⁶:** O(n log n) / O(n). Sorting, binary search, BFS/DFS, two pointers, prefix sums.
- **n ~10⁹:** O(√n) or better. Trial division, math formula, O(log n).

![image (2)](/uploads/1797527400916-1797526530124-image-2.webp)

Rough numbers: constants and time limits matter. Still, this check before coding saves many wasted submissions.

## 5. Core techniques you will use constantly

### Prefix sums
Range sum in O(1) after O(n) build.

```cpp
vector<long long> p(n+1);
for(int i=0;i<n;i++) p[i+1]=p[i]+a[i];
// sum of a[l..r] = p[r+1]-p[l]
```

### Binary search on answer
If "x works" flips from false to true as x grows, find the first true.

```cpp
long long lo=0, hi=1e9;
while(lo<hi){
  long long mid=(lo+hi)/2;
  if(ok(mid)) hi=mid; else lo=mid+1;
}  // lo = smallest valid
```

### Two pointers
Sorted array, pair with sum = k in O(n).

```cpp
int i=0, j=n-1;
while(i<j){
  long long s=a[i]+a[j];
  if(s==k) break;
  (s<k) ? i++ : j--;
}
```

### BFS (shortest path, unweighted)

```cpp
vector<int> d(n,-1); queue<int> q;
d[s]=0; q.push(s);
while(!q.empty()){
  int u=q.front(); q.pop();
  for(int v: g[u]) if(d[v]<0){
    d[v]=d[u]+1; q.push(v);
  }
}
```

### DP template: coin change (min coins)
`dp[x]` = fewest coins to make amount x.

```cpp
vector<int> dp(X+1, INT_MAX); dp[0]=0;
for(int x=1;x<=X;x++)
  for(int c: coins)
    if(x>=c && dp[x-c]!=INT_MAX)
      dp[x]=min(dp[x], dp[x-c]+1);
```

### Stress test a greedy
Write brute force + your fast solution + random small input generator. Run all three in a loop until outputs differ. The first differing input is your counterexample.

**DP table picture** (coins {1,3,4}, X=6):

![image (3)](/uploads/1797527402155-1797526531402-image-3.webp)

## 6. Solving a problem, step by step

1. **Read everything.** Input format, constraints, notes. Restate it in 1–2 plain sentences without the story.
2. **Solve the sample by hand** and match the expected output.
3. **Brute force first.** Write the simplest solution mentally and compute its complexity.
4. **Compare with constraints.** Too slow? Find the repeated work (sort, prefix sum, hash map, binary search, DP).
5. **Test the idea on small cases** on paper. Include n = 1, all equal, max and min values.
6. **Code, run samples, test your own edge cases,** then submit.

### When stuck
Give it **30–45 min** of real effort → check tags / a hint → read the editorial.

### After the editorial
Close it. Re-implement from scratch. A few days later, solve 2–3 similar problems. This is what makes it stick.

Further reading: Codeforces blog "How to read problem statements" by Um_nik.

## 7. Judge verdicts → what to check

- **WA** (wrong output on some test): check edge cases, overflow, uninitialised variables, off-by-one.
- **TLE** (too slow): check complexity vs constraints, fast I/O, accidental O(n²) inside loops.
- **RE** (crashed): check index out of range, division by zero, deep recursion.
- **MLE** (too much memory): check huge arrays, too many container copies (pass by reference).
- **CE** (doesn't compile): check compile locally first; check compiler/header differences.

## 8. Sheets & where to practise

### Striver's A2Z DSA Sheet
Free, topic-ordered (basics → arrays → recursion → sorting → binary search → linked lists → stacks/queues → trees → graphs → DP → tries). Video playlist on takeUforward, progress tracker included.

- Go topic by topic; don't jump to DP.
- Attempt first, watch after.
- Problem count changes; don't chase it.
- Interview-oriented: add Codeforces/CSES for contests.

### CP-31 (TLE Eliminators)
By Priyansh Agarwal. 31 hand-picked Codeforces problems per rating, **800 → 1900**. Organised by difficulty, so it suits contest prep.

- Start at the rating that takes effort, usually 800.
- Finish most of a level before moving up.
- Cap at 30–45 min, then hints, then editorial, then re-solve.
- Pair with A2Z: learn there, apply here.

- **Codeforces**: Filter by rating/tag. Div. 3 / Div. 4 contests suit beginners. EDU has free courses.
- **AtCoder**: ABC contests: clean statements, great first 3–4 problems.
- **CSES**: Few hundred problems by topic; standard techniques one at a time.
- **USACO Guide**: Lessons + problem lists by topic and difficulty.
- **CodeChef / LeetCode**: Regular contests / interview-style problems.

**Difficulty rule:** practise slightly above your comfort. At rating ≈ 800, use 800–1000. Move up when you solve most within ≈ 30 min. Move to the next topic when you can solve most problems of this one, at your level, without help.

## 9. Contests

- **When to start:** After roadmap steps 1–2, usually month 1–2.
- **First goals:** Solve A, then B. Rank is irrelevant for now.
- **Upsolve:** After each contest, solve what you missed (use the editorial). Most of the learning happens here.
- **Virtual contests:** Replay a past contest with its original timer.

## 10. Common mistakes

- Watching tutorials, solving nothing.
- Copying solutions you can't explain.
- Jumping to advanced topics early.
- Ignoring n = 1, empty input, max values.
- Using int when answers exceed 2×10⁹.
- Not reading constraints.
- Practising only topics you enjoy.
- Quitting after a bad contest. Early ones are bad for everyone.

## 11. First three months

Assumes basic programming knowledge and 1–2 hours a day. New to coding? Spend longer on month 1.

### Month 1: Foundations
- Basics, arrays, strings, Big-O.
- Easy problems daily.

### Month 2: Toolkit
- Sorting, binary search, two pointers, prefix sums, STL.
- Enter Div. 3/4 or ABC; upsolve each.

### Month 3: Structures
- BFS, DFS, basic greedy, DP intro.
- Start A2Z, CSES or CP-31 seriously.

After month 3: list your weak topics and spend the next block on those.

## 12. Resources

CP-Algorithms · CS50 · C++ Reference · CSES · Striver A2Z · TLE Eliminators CP-31 · Codeforces + EDU · USACO Guide · AtCoder

Progress is slow at the start. An hour-long problem today becomes a five-minute problem later. Stuck? Ask the CP wing early.
