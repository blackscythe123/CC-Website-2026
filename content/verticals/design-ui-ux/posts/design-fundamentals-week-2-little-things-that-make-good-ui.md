---
title: 'Design Fundamentals Week 2: Little Things That Make Good UI'
date: '2026-12-09'
author: Gautham Narayan G
authorUsername: gautham-gln
authorAvatar: 'https://github.com/gautham-gln.png'
summary: >-
  Want to know what makes a UI look clean and feel effortless? Read on to
  discover the 4 little details that make all the difference!
targetPortals:
  - main-portal
  - design-portal
vertical: design-ui-ux
coverImage: /uploads/1796800142999-week2-cover.png
tags:
  - design-ui-ux
  - ui
  - ux
  - design-fundamentals
---
The Design Fundamentals, Week 2 of 8

Why do some screens feel clean and calm while others feel messy, even when they do the same job? Usually it comes down to a handful of small details that nobody points out. Last week we separated UI from UX. This week we stay on the UI side and look at four of those details: spacing, alignment, consistency and visual hierarchy.

None of them takes special talent, and all of them can be learned. Once you know what to look for, you will start seeing them in every app you open.

## 1. Spacing

Space tells the eye which things belong together. Items that sit close to each other read as a group. Items with a gap between them read as separate. Designers call this proximity.

Picture a product card. The name, the description and the price sit close together because they describe the same thing. The "Add to cart" button sits a little further down because it is a different kind of element, an action. When every gap on the card is tiny, nothing looks grouped and the card feels crowded. When every gap is huge, the card falls apart into separate pieces.

![spacing](/uploads/1796800144426-spacing.png)

Two words you will hear from developers are padding and margin. Padding is the space inside an element, between its edge and its content. Margin is the space outside it, between it and its neighbours.

Most designers do not pick spacing by eye each time. They choose a small set of values and reuse them, and a common set is multiples of 8: 8, 16, 24, 32, 48. The result is a steady rhythm across the whole product, and developers get a short list of numbers to build with instead of hundreds of one-off values.

If you are unsure how much space to leave, leave a bit more than feels natural. Beginners almost always leave too little.

## 2. Alignment

Every element on a screen should line up with something else. When several items share the same left edge, your eye picks up an invisible line and follows it down the page. That line makes the screen feel organised, even though nobody ever sees it.

![alignment](/uploads/1796800149906-alignment.png)

Left-aligned text is the easiest to read in languages written from left to right, because each line starts in the same place. Centred text is fine for a short heading, but a centred paragraph is tiring to read since every line begins somewhere new. Mixing left, centre and right alignment inside one block looks accidental.

A few pixels of difference is enough to make a screen feel slightly wrong, even when people cannot say why. Design tools like Figma have align buttons and snapping guides that fix this, so use them instead of judging by eye.

## 3. Consistency

A button should look and behave the same way on every screen. Same colour, same corner shape, same size for the same kind of action. The same goes for icons, and for wording: if one screen says "Save" and another says "Submit" for the same action, people stop and wonder whether they do different things.

![consistency](/uploads/1796800145743-consistency.png)

Consistency saves effort. Someone who learns how your app works on the first screen can reuse that knowledge everywhere else. Every inconsistency forces them to relearn something.

It also applies beyond your own product. People expect a magnifying glass to mean search and a cart icon to mean cart, so following those habits makes your design easier to use right away.

Teams keep everything consistent by writing their choices down in one shared place: colours, spacing, button styles and more. That collection is called a design system, and we will come back to it in Week 8.

## 4. Visual hierarchy

On any screen, people need to know where to start. Visual hierarchy is the order in which you want them to notice things. You control it with size, colour and contrast, boldness, position and space around an element. Bigger, bolder and higher-contrast things get noticed first.

Think of a checkout screen. "Pay now" should stand out more than "Cancel" or "Back to cart". If both buttons are identical filled buttons, the person has to read both and decide, which slows them down. A good rule of thumb is one main action per screen, with everything else quieter.

![hierarchy](/uploads/1796800147138-hierarchy.png)

The same idea works inside a block of text. A heading is larger than the body text under it, and a price is usually heavier than the description next to it.

There is a quick way to check your hierarchy. Squint at the screen until the details blur. Whatever you can still make out is what the design is telling people to look at first. If that is not the thing you want them to notice, adjust the size, colour or position until it is.

## A real-life example: a restaurant menu

You do not need an app to see all four of these at work. Look at any restaurant menu.

The menu on the left is the kind that makes you stop and hunt. Every dish is the same size, nothing is grouped, each price sits wherever the name happens to end, and a few lines are bold or italic for no reason. The menu on the right lists the same dishes and prices, and you can scan it in seconds.

![menu](/uploads/1796800148438-menu.png)

Four small changes made the difference. Dishes are grouped under headings like Tiffin, Meals and Beverages, with extra space between the groups. That is spacing. Every price sits on the same right edge, so your eye can run down the column and compare. That is alignment. Each dish is written in the same style, which is consistency. The section headings are bold and larger than the dishes, so you know where each group starts, and that is hierarchy.

## What about fonts?

Fonts belong on this list too, because the way text is sized and weighted does a lot to create hierarchy. Typography has enough in it for a post of its own, so we cover it next week.

## Try it yourself

Take a screenshot of an app you use often and do three checks. First, draw a vertical line down the left edge of the content and see how many items sit on it. Second, squint at the screen and note what stands out most. Third, look for two buttons or icons that do the same job but look different. Most apps, even good ones, have at least one slip.

## Quick recap

- Spacing groups related things and separates unrelated ones, and a fixed set of values keeps it steady.
- Alignment gives elements shared edges that the eye can follow.
- Consistency means the same thing looks and works the same way everywhere.
- Hierarchy decides what people notice first, so make the most important thing the loudest.

Next week: typography, and why a font is only the beginning.
