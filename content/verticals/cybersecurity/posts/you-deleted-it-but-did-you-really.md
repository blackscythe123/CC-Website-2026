---
title: You Deleted It. But Did You Really?
date: '2026-12-28'
author: Flashgrey
authorUsername: FlashGrey3000
authorAvatar: 'https://github.com/FlashGrey3000.png'
summary: >-
  Deleting a file doesn't always mean its data is permanently gone. Explore how
  data can survive in storage, RAM, and SSDs, along with the security
  vulnerabilities that make recovering it possible.
targetPortals:
  - main-portal
  - cybersecurity-portal
vertical: cybersecurity
coverImage: /uploads/1798490035872-yandere-data-cover-img.png
tags:
  - Digital Footprint
  - Digital Forensics
---
You select a file, hit delete, maybe even empty the Recycle Bin, and feel a small sense of closure. Your computer, meanwhile, has mostly just agreed to stop talking about it.

So what does “deleted” mean? Forgetting where something is? Marking the space as free? Or destroying it? These are very different things, and the gap between them is where security researchers like to hang out.

## Unlink and let go (but not really)

On Linux, deleting a file calls something honestly named [`unlink()`](https://man7.org/linux/man-pages/man2/unlink.2.html). It removes a *name* from a directory. The file itself survives as long as another name or an open program still points to it. Try this out for yourself.

```c
#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>

int main(void) {
    int fd = open("secret.txt", O_CREAT | O_RDWR | O_TRUNC, 0600);
    if (fd < 0) { perror("open"); return 1; }

    write(fd, "THE SECRET SURVIVES", 19);
    unlink("secret.txt");          // the name is gone

    char buf[32] = {0};
    lseek(fd, 0, SEEK_SET);
    read(fd, buf, sizeof(buf) - 1);
    printf("Still readable: %s\n", buf);

    close(fd);                     // now the space can be reclaimed
    return 0;
}
```

Run `gcc unlink_demo.c -o unlink_demo && ./unlink_demo`, and the “deleted” secret prints right back. This isn’t a bug; it’s how Linux is designed. And even after `close()`, the blocks are only marked as free. Nobody promised to scrub them.

> ![image](/uploads/1798490037744-image.png) Ah yes

## `free()` is not a paper shredder

RAM plays the same trick. When a C program calls `free(ptr)`, it is telling the memory allocator, “I’m done, someone else can have this.” It is not saying “erase this.” The allocator may overwrite a few bytes for its own bookkeeping, but much of your old data can sit there until something reuses the space.

One level down, the operating system maps your program’s *virtual* addresses to *physical* memory using page tables. Removing a mapping takes away the address, not necessarily the contents. (A single `free()` often doesn’t even do that.) The good news: before the kernel hands a used page to another process, it wipes it. The risk is mostly your own program leaking its own leftovers.

So can you just `memset()` the secret to zero? Careful. If the compiler sees you never read that memory again, it may optimise the wipe away. Use functions built for the job, such as `explicit_bzero()` or OpenSSL’s `OPENSSL_cleanse()`.

> 

![free-meme](/uploads/1798490038827-free-meme.png)



## The cold case (literally)

Surely pulling the plug settles it? RAM is “volatile”, after all. In 2008, J. Alex Halderman and colleagues showed that [volatile doesn’t mean instant](https://jhalderm.com/pub/papers/coldboot-sec08.pdf). DRAM fades over seconds at normal temperatures, and chilled chips can hold data for minutes or even hours.

Each bit lives in a tiny capacitor that leaks charge, which is why RAM must be constantly refreshed. Cold slows the leak. The researchers cooled memory, rebooted or moved it to another machine, and read what was left.

The scary part is *what* was left: disk encryption keys. They defeated popular tools including BitLocker, FileVault and TrueCrypt. Your disk can be beautifully encrypted while the key lounges in RAM. The attack needs physical access, and newer hardware and configurations can make it harder, but the lesson holds: off is not the same as empty.

> ![RAM-escanor-meme](/uploads/1798490040739-ram-escanor-meme.png)


## Your SSD has trust issues

Fine, overwrite the file then. On an SSD, that may not hit the old data at all. Flash memory can’t simply be rewritten in place, so a controller writes the new version elsewhere and quietly updates its map. Wear levelling spreads writes around, and garbage collection cleans up *later*, on its own schedule.

In 2011, researchers at UC San Diego [pulled data straight off SSD flash chips](https://www.usenix.org/legacy/events/fast11/tech/full_papers/Wei.pdf) after trying to erase it. Their findings:

- Built-in erase commands can work, but some manufacturers implemented them incorrectly.
- Overwriting the whole drive twice usually worked, but not always.
- None of the hard-drive techniques for erasing a single file worked.

Drives have changed since then, and TRIM helps by telling the SSD which blocks are no longer needed. But TRIM is a housekeeping hint, not a certificate of destruction. Copies can also hide in swap, hibernation files, temporary files and backups.

## Side quest: when memory misbehaves

These two aren’t about deleted data, but they show how much goes on beneath the neat abstractions we trust.

**Rowhammer (2014).** Researchers found that [hammering one row of DRAM with repeated accesses](https://users.ece.cmu.edu/~yoonguk/papers/kim-isca14.pdf) can flip bits in neighbouring rows. It’s like slamming your door until your neighbour’s photo frames fall over. A later proof of concept, [GLitch](https://www.vusec.net/projects/glitch/), even triggered it from a web page on some older Android phones.

**Meltdown (2018).** Modern CPUs guess ahead to save time. [Meltdown](https://meltdownattack.com/meltdown.pdf) abused this to let an ordinary program infer protected kernel memory. The CPU threw away the forbidden result, but left clues behind in its cache. Operating systems had to be patched.

## So how do you really delete things then?

It depends on where it lives and who is looking for it. [NIST’s media sanitization guide (SP 800-88 Rev. 2)](https://csrc.nist.gov/pubs/sp/800/88/r2/final) describes three levels: **Clear** (resists simple recovery), **Purge** (resists serious lab techniques) and **Destroy** (the media is finished, and so are you two).

- **Secrets in code:** keep them in memory briefly, then wipe them properly.
- **Your laptop:** turn on full-disk encryption from day one, and shut down fully when it could be stolen.
- **Selling or donating a drive:** use the maker’s secure erase or sanitize feature.
- **Encrypted drives:** destroy the key, and the data becomes unreadable noise. This is *cryptographic erasure*.

## Last words

Deleting a file is usually just the first step. It disappears from view, but the data might still be somewhere on your drive or in memory. Sometimes it takes a little more work to make sure it's actually gone.

If this made you curious, run the experiment above, then explore memory forensics with [Volatility 3](https://github.com/volatilityfoundation/volatility3) on a virtual machine you own. You may never look at the Delete key the same way again.
