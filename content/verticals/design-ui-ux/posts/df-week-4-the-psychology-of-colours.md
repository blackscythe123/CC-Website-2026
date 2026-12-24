---
title: 'DF Week 4: The Psychology of Colours'
date: '2026-12-24'
author: Gautham Narayan G
authorUsername: gautham-gln
authorAvatar: 'https://github.com/gautham-gln.png'
summary: >-
  Learn how to use colour in interface design through hue, saturation, colour
  combinations, the 60-30-10 rule, colour psychology, contrast and accessibility
  to create clear, inclusive designs.
targetPortals:
  - main-portal
  - design-portal
vertical: design-ui-ux
coverImage: /uploads/1798123256098-week4-cover.png
tags:
  - design-ui-ux
  - design-fundamentals
  - ui
  - ux
---
The Design Fundamentals, Week 4 of 8

Why does a red button feel urgent while a blue one feels calm? Colour changes how an interface feels before anyone has read a single word. It also decides whether the text can be read at all. This week covers how colours are described, how to combine them, what they tend to mean and how to keep them usable for everyone.

## Hue, saturation and brightness

Three words describe any colour, and design tools like Figma and Canva show them as sliders.

Hue is the colour itself: red, blue, green and so on. Saturation is how intense the colour is. A highly saturated colour looks vivid, and a low-saturation one looks washed out or greyish. Brightness is how light or dark the colour is.

Knowing these helps when a colour feels wrong. If a blue looks too loud, you usually do not need a different blue, only a less saturated one. If a button needs a pressed state, a slightly darker version of the same hue works well.

On screens, every colour is mixed from red, green and blue light, and each colour gets a code. A hex code like #1F2A44 is simply that mix written in a short form. You will see these codes everywhere in design and development.

## Colour combinations

The colour wheel arranges hues in a circle, and the position of colours on it tells you how well they work together. Three combinations cover most needs.

Complementary colours sit opposite each other on the wheel, like blue and orange. The contrast between them is strong, so they work well when one is the main colour and the other is a small accent.

Analogous colours sit next to each other, like blue, blue-green and green. They feel calm and harmonious, though with so little contrast between them you need to take care that the text and buttons still stand out.

Triadic colours are three that are evenly spaced around the wheel, like orange, green and purple. They feel lively and balanced, and they look best when one colour clearly leads and the other two support it.

If you are ever stuck, a single hue in several shades is a safe and clean choice.


![colour-harmonies](/uploads/1798123257341-colour-harmonies.png)



## The 60-30-10 rule

Having a combination is only half the job. You also need to decide how much of each colour to use, and a handy guideline borrowed from interior design is the 60-30-10 rule. About 60 percent of the screen is a dominant neutral, usually the background. About 30 percent is a secondary colour, used for headers, cards and navigation. The last 10 percent is the accent, kept for the most important buttons and actions.

The accent works because it is rare. If everything on a screen is bright, nothing stands out, and this is the same hierarchy idea from Week 2 applied to colour.


![sixty-thirty-ten](/uploads/1798123258455-sixty-thirty-ten.png)



## What colours tend to mean

Colours carry associations. Red often suggests energy, urgency or danger. Blue suggests trust and calm, which is one reason it appears so often in banking and payment apps. Green suggests growth and success, and yellow suggests optimism and caution. Orange feels friendly and playful, and purple feels creative or premium.


![colour-meanings](/uploads/1798123259939-colour-meanings.png)



Treat these as starting points and not as rules. Meanings change with culture and context. Red means stop or danger in many places, but in India and China it is also the colour of celebration and good luck. White is worn at weddings in some cultures and at funerals in others. A colour also means different things depending on where it sits: red on an error message and red on a sale banner send very different signals.

## Contrast and accessibility

A colour pairing can look great and still be unreadable. Contrast ratio is the number that measures how different two colours are in lightness, from 1 to 1 for identical colours up to 21 to 1 for black on white.

The accessibility guidelines most designers follow, called WCAG, ask for at least 4.5 to 1 for normal body text. Large text, icons and the borders of input fields need at least 3 to 1. Light grey text on a white background is a common failure. It looks elegant and quietly excludes anyone with weaker eyesight, or anyone reading in bright sunlight on a phone.


![contrast](/uploads/1798123261209-contrast.png)



You do not need to calculate ratios by hand. The WebAIM Contrast Checker is a free website where you enter two colours and it tells you the ratio and whether it passes.

Roughly 1 in 12 men and 1 in 200 women have some form of colour vision deficiency, most often trouble telling red from green. That leads to a second rule: never use colour as the only way to give information. An error shown only by turning a field red will be missed by some people. Add an icon, a label or a short message and everyone gets it.

## A real-life example: a traffic light

A traffic light is one of the most successful colour systems in the world. Red means stop, amber means get ready and green means go, and people learn it as children.


![traffic-light](/uploads/1798123262528-traffic-light.png)



The designers also had to think about people who cannot tell red from green. The answer is position: red is always on top and green is always at the bottom, so the meaning survives even without colour. The same idea works in an app. Compare three plain coloured dots with three badges that say Failed, Pending and Paid, each with its own icon. Take the colour away and the dots become almost identical greys, while the badges still read perfectly.

## Try it yourself

Pick one screen from an app you use and run three checks. First, estimate the 60-30-10 split and see whether the accent colour is saved for the main action. Second, switch your phone to greyscale, which most phones offer in the accessibility settings, and see whether you can still tell what is important and what every status means. Third, enter one text colour and its background into the WebAIM Contrast Checker and see whether it passes.

## Quick recap

- Hue is the colour, saturation is its intensity and brightness is how light or dark it is.
- Complementary, analogous and triadic combinations give you reliable starting points, and the 60-30-10 rule tells you how much of each to use.
- Colour meanings are common associations that shift with culture and context.
- Text needs a contrast ratio of at least 4.5 to 1, and colour should never be the only signal.

Next week: the anatomy of a great interface, covering layouts, grids, whitespace and components.
