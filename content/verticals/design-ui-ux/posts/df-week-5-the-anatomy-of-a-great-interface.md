---
title: 'DF Week 5: The Anatomy of  a Great Interface'
date: '2026-12-31'
author: Gautham Narayan G
authorUsername: gautham-gln
authorAvatar: 'https://github.com/gautham-gln.png'
summary: >-
  Why do some interfaces feel instantly easy to use? Discover how layouts,
  grids, whitespace and reusable components work together to create clean,
  organised and intuitive designs.
targetPortals:
  - main-portal
  - design-portal
vertical: design-ui-ux
coverImage: /uploads/1798709779789-week5-cover.png
tags:
  - design-ui-ux
  - design-fundamentals
  - ui
  - ux
---
The Design Fundamentals, Week 5 of 8

Why do some screens feel organised before you have read a single word? Month 1 was about how an interface looks: small details, type and colour. Month 2 is about how it works for the people using it, and that starts with structure. This week covers four building blocks: layouts, grids, whitespace and components.

## Layout

A layout is where things sit on the screen and how they relate to each other. Most interfaces use one of a handful of patterns.

A single column stacks everything from top to bottom. It suits articles, forms and phone screens, because there is one clear order to read in.

A sidebar with a content area keeps navigation on one side and the main work on the other. Dashboards and settings pages use it.

A card grid shows equal-sized cards in rows. Shopping apps, photo galleries and social feeds work this way.

A hero with sections puts one large banner at the top and sections below it. Landing pages and event sites use it a lot.



![layouts](/uploads/1798709781267-layouts.png)


There is also the question of where people look first. Eye-tracking studies, the best known of them by the Nielsen Norman Group, found that people often scan a text-heavy page in an F shape. They read across the top, then a shorter way across a little lower, then down the left edge. It is a tendency and not a law, but it gives a useful habit: put the most important things at the top and the left, and start headings and links with the words that matter. On simple pages with little text, eyes tend to move in a Z, from top left across to the right, then diagonally down and across again.

## Grids

A grid is a set of invisible columns that every element on the page is lined up against. It has three parts. Margins are the empty space at the left and right edges. Columns are the lanes that hold the content. Gutters are the fixed gaps between columns, so blocks never touch.

Desktop layouts commonly use 12 columns, because 12 divides evenly into halves, thirds, quarters and sixths. A heading might span all 12 columns, a text block might span 7 and an image 5, and three cards might span 4 each. Tablets often use 8 columns and phones 4, so the same design can shrink without falling apart.


![grid](/uploads/1798709782513-grid.png)


In Week 2 you saw that alignment makes a screen feel calm. A grid is alignment for the whole page. Because everything snaps to the same columns, the eye finds the edges lining up even when it cannot say why. The 8-point spacing scale from Week 2 fits in neatly here, since gutters of 16 or 24 pixels sit comfortably on it.

You do not have to fill every column. Leaving some empty is normal, and it often looks better. Figma and Canva both let you switch on a layout grid, so you can try it yourself without any maths.

## Whitespace

Whitespace is the empty space around and between things. It is also called negative space, and it does not have to be white. Beginners often see it as wasted room, so they fill every corner. It does real work.

There are two kinds. Micro whitespace is the small gaps: between lines of text, between an icon and its label, inside a button. Macro whitespace is the larger gaps: between sections, around the content and in the margins. Micro whitespace makes things readable, and macro whitespace makes a page feel organised.



![whitespace](/uploads/1798709783770-whitespace.png)


Whitespace also controls attention. An element with plenty of room around it stands out, and one with no room blends into its neighbours. Google's search page is the classic case. It is almost entirely empty apart from one search box, so there is only one thing to do and no way to miss it.

There is a limit, though. If you add space everywhere, elements drift apart and stop looking related. Keep related things close together and separate unrelated things with more room, which is the proximity idea from Week 2.

## Components

Components are the reusable building blocks of an interface. The common ones are buttons, input fields, cards, tabs, selection controls like toggles and checkboxes, and navigation bars. A screen is just components arranged on a grid with whitespace between them.



![components](/uploads/1798709784887-components.png)


Two habits make components work well. The first is consistency. A primary button should look and behave the same on every screen, so people learn it once. The second is states. A component is not one picture but several. A button has a default look, a pressed look and a disabled look. An input field has a normal look, a focused look when someone clicks into it and an error look when something is wrong. Designing only the default state is a common beginner mistake, and it shows the moment someone tries to use the product.

Size matters on touch screens as well. Apple recommends tappable targets of at least 44 by 44 points, and Google's Material Design suggests 48 by 48. Anything smaller and thumbs miss.

When a team gathers its components, with rules for how to use them, into one shared library, that library is called a design system. We will look at it briefly in Week 8.

## A real-life example: a supermarket

You already use a well-designed layout every time you go shopping. Signs hang above each aisle and tell you where things are, which is navigation. The shelves are the same size and stand in neat rows, which is a grid. The aisles are wide enough for two trolleys to pass, which is whitespace. Every shelf unit and price tag follows the same style, so you read them without thinking, and those are consistent components. At the end of it all is the checkout, the one place everyone ends up, which is the primary button.



![supermarket](/uploads/1798709786053-supermarket.png)


Now picture the same shop with the shelves scattered at random, the aisles too narrow to walk through and no signs. The products have not changed, but most people would walk out. An interface works the same way. People judge the structure before they judge the content.

## Try it yourself

Open any app or website you use often and run three checks. First, name its layout pattern: single column, sidebar, card grid or hero. Second, look for the grid. Imagine a vertical line down the left edge of each element and see how many share the same few lines. Third, count the different button styles on one screen. If there are more than three or four, the components are probably inconsistent.

## Quick recap

- A layout pattern gives a screen its basic shape, and most screens use one of four.
- A grid of margins, columns and gutters keeps every element aligned.
- Whitespace separates, groups and draws attention, so it is never wasted.
- Components are reusable parts, and each one needs several states and a comfortable size.

Next week: designing for the user, covering research, personas and pain points.
