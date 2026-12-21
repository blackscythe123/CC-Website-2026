---
title: 'Think Before You Click: The Hidden Traps Behind Everyday Phishing'
date: '2026-12-21'
author: Tushyent N P
authorUsername: Tushyent
authorAvatar: 'https://github.com/Tushyent.png'
summary: >-
  Learn to identify red flags and stay safe online. Spot fake internship offers,
  phishing links and malicious coding assignments.
targetPortals:
  - main-portal
  - cybersecurity-portal
vertical: cybersecurity
coverImage: /uploads/1797877758114-kxkw0tyj8_kr0wdzrgvwmdu90hre6hrfrdbgeqp9.jpg
tags:
  - cybersecurity
  - PhishingAwareness
  - ThinkBeforeYouClick
  - StayCyberSafe
  - OnlineSafety
  - EthicalHacking
---
# One Click Away: How a Phishing Attack Actually Works

*That internship link, recruiter DM or “quick setup command” may look harmless. The safest habit is simple: pause, verify, then act.*

You are scrolling through LinkedIn or a WhatsApp group when a message catches your eye:

> 🎓 **INTERNSHIP PROGRAM 2026–2027** 🚀  
> Live training and real-time projects.  
> Internship and project certificates.  
> Performance-based stipend up to ₹15,000.  
> Placement assistance.  
> **Apply now — fill out the Google Form to get started!**

It sounds like a decent opportunity. It is aimed at students, promises practical experience and gives you a quick way to apply. Maybe you are between classes, checking messages on your phone, and the form is only one tap away.

Now imagine a different situation. A recruiter says your profile has been shortlisted for a developer role and shares a coding assignment on GitHub. Or a meeting page claims your microphone is not working and asks you to paste a command into your terminal to fix it.

These situations look different, but they can exploit the same weakness: **we often act before we verify.**

Phishing is not just an email asking for your password. It is a form of social engineering in which an attacker creates a believable reason for you to click a link, open a file, share information, make a payment or run something on your device. The message is only the beginning. The real damage can happen in the action that follows.

![A person working at a laptop](https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1400&q=85)

## 1. The opportunity that arrives in your inbox

Students are constantly looking for internships, workshops, hackathons and placement opportunities. Scammers know this and use attractive promises to get attention:

- “Limited seats — apply immediately!”
- “Get certified by industry experts.”
- “Guaranteed placement assistance.”
- “Earn up to ₹15,000 while learning.”
- “Shortlisted candidates must complete verification today.”

Of course, these phrases do not automatically mean an opportunity is fraudulent. Legitimate programmes advertise certificates, stipends and application forms too. The important thing is to **verify the organisation and its process before sharing your information.**

Look beyond the poster or message. Does the organisation have a credible website? Is the opportunity listed on its official careers page? Does the sender use an official company email address? Can you find independent information about the programme and its previous batches?

Be especially careful if the next step involves a registration fee, security deposit, paid training package or a request for banking details. A genuine job opportunity should not require you to pay an unknown person to unlock an offer.

## 2. The email looks familiar. The address tells another story.

One common phishing technique is impersonating a trusted brand. The logo, colours and wording may look familiar, but the sender's address or website domain may be slightly different.

Consider this lookalike:

**microsoft.com** vs. **rnicrosoft.com**

In the second address, the first character is not an `m`. It is the two letters `r` and `n` placed together. At a glance, `rn` can resemble `m`, especially when you are reading quickly on a phone.

![Lookalike-domain meme](https://preview.redd.it/peta-do-you-know-v0-fb1rnra2r7wf1.jpeg?width=1080&crop=smart&auto=webp&s=e7e33ffd1c85b3ca1c4028e9498900796390c00e)

This is known as a **lookalike-domain trick**. An attacker chooses an address that visually resembles a legitimate one. Similar tricks can involve extra characters, swapped letters, hyphens or characters that look alike.

There is a reason the “people who know” version of the `rnicrosoft` meme is funny: one group sees an ordinary Microsoft password-reset email; the other notices that the domain actually says `rnicrosoft`, not `microsoft`.

The joke carries a useful security lesson: **read the actual domain, not just the display name or logo.**

A few habits can help:

- Expand the sender details and inspect the complete email address.
- Check the website domain carefully before entering credentials.
- Do not assume a familiar logo or HTTPS padlock proves that a website is genuine.
- If a password-reset email is unexpected, open the service through its official app or by typing its known address yourself.

## 3. The recruiter who wants you to run the assignment

This is especially relevant to computer science students.

A recruiter contacts you on LinkedIn with an attractive software internship or developer role. The profile looks professional, and the conversation sounds normal. Then comes the “take-home assignment”: a repository, a compressed project or a link to a supposed interview platform.

The instructions may be simple:

> Clone the repository, install the dependencies, run the project and send us a screenshot.

That can be a perfectly normal part of a technical assessment. But **code is not safe just because it is called an assignment.**

For example, in Node.js projects, `npm install` can run lifecycle scripts declared by packages. A malicious project can use these scripts to execute code during installation. Other project files, editor tasks and setup scripts can also perform actions when opened or run.

In February 2026, developer Paul Ilves published a warning about fake LinkedIn recruiters sending candidates take-home projects that could execute malicious code when installed or started. The lesson is simple: do not trust an unfamiliar repository just because it came with a job opportunity.

**A coding assignment should test your ability to write code — not your willingness to run unknown code on your personal machine.**

Before running a project:

- Verify the recruiter and role through the company's official website or a separately obtained company contact.
- Inspect the repository first. Check `package.json`, install scripts, startup scripts and unfamiliar files.
- Be cautious with dependencies, shell scripts, binaries and commands that download and execute remote content.
- Never run unknown scripts with administrator or root privileges.
- If you need to assess an unfamiliar project, use an isolated virtual machine or disposable environment without personal accounts, sensitive files or shared credentials.

Isolation reduces risk, but it does not make unknown code automatically safe.

## 4. Urgency, emojis and the pressure to act

Phishing messages often try to create an emotion before asking you to do something.

🚨 **URGENT: Your account will be blocked today!**  
🎉 **Congratulations! You have been shortlisted!**  
⏳ **Only 10 seats left — complete verification now!**  
💼 **Your internship offer expires in 30 minutes!**

Emojis are not proof of a scam. Legitimate organisations use them too. But a message combining dramatic formatting, excessive urgency, vague promises and an unexpected link deserves a closer look.

Attackers want you to focus on what you might lose if you wait — an internship, an offer, access to an account or a place in a programme. That pressure can make you overlook the sender, the URL or the permissions being requested.

**Take a breath before acting.** A real deadline can be checked through an official channel. A legitimate recruiter should be able to explain the process without asking you to bypass basic security.

## The takeaway

The next phishing attempt might arrive as an internship poster, a password-reset email, a LinkedIn recruiter, a GitHub assignment or a meeting page that claims something needs fixing.

The packaging changes, but the trick stays familiar: **get you to trust first and think later.**

You do not have to reject every opportunity or distrust every message. You just need to stop treating an unexpected request as automatically safe.

Before your next click, form submission, download or terminal command, ask yourself:

**“What if this is malicious — and what would happen if I do exactly what it asks?”**

That small pause can protect your account, your data, your laptop and even the organisation connected to it.

---

### Further reading

- [Google Threat Intelligence Group: Agentic Threat Activity Crosses a Significant Threshold](https://cloud.google.com/blog/topics/threat-intelligence/agentic-threat-activity-crosses-a-significant-threshold) — reporting on fraudulent recruiter profiles, ClickFix lures and the SOMBERMEME backdoor.
- [Paul Ilves: Stop running “take-home” projects from LinkedIn recruiters](https://www.linkedin.com/pulse/scam-alert-stop-running-take-home-projects-from-linkedin-paul-ilves-lk6ce) — examples of malicious code hidden in developer assignments.
- [CERT-In: Digital Safety Compass Handbook](https://www.cert-in.org.in/PDF/CSH_Booklet25.pdf) — guidance on fake job proposals and online safety.
- [CERT-In: AI-Enhanced Phishing & Social Engineering](https://cert-in.org.in/PDF/AI_booklet.pdf) — advice on identifying and responding to convincing phishing messages.

*Stay curious. Stay careful. Think twice before you click — and especially before you run anything.*
