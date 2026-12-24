---
title: "Tarmac Stack: towing planes in the browser"
date: 2026-12-24 08:00:00 +0000
categories: [Games]
tags: [physics, simulation]     # TAG names should always be lowercase

layout: post

toc: false
---

Tarmac Stack is a small 3D game about moving aircraft on the ground. You drive the tug, line up the towbar, drop the pin, and pull or push the plane to its spot without breaking the pin or turning the nose gear past its limit.

You work the ramp for Jacob's Jet Center, an invented company at the real Billings Logan airport in Montana, in the morning or at sunset. There are two tugs to pick from: a smooth burgundy one, and a green one with more power that jerks a little.

[![The burgundy tug lining up with a Beechcraft Bonanza on the ramp at Billings](/assets/img/2026-12-24-tarmac-stack/game.jpg)](/tarmac-stack/)

**[Play Tarmac Stack](/tarmac-stack/)**

It runs in the browser on a phone or a computer. The first load is about 4 MB.

- On a phone, use the on-screen steering pad and drive lever.
- On a computer, use W and S to drive, A and D to steer, Space to brake and H to hook up.

There are three ways to play: work through a shift from one plane to the next, fit several aircraft into one hangar, or tow any plane around an open ramp.

Under the game is a rigid-body simulation of the tug, the towbar and the aircraft. Swinging the bar turns the nose wheel, and the joint has free play, so the rings knock together before they pull. Aircraft dimensions mostly follow published figures, but several tow limits are estimates. The land and runways come from map data, credited in the game's menu, while building heights and parked aircraft are estimates. It is a game, not guidance for real towing.
