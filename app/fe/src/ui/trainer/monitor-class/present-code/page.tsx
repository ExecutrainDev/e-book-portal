"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Navbar } from "@mis/ui/navbar";
import { useApi } from "@/hooks/use-api";

type TrainingDetailResponse = {
  training: {
    id: string;
    classCode?: string;
    courseName?: string;
  };
};

/**
 * Authentic, scannable QR Code SVG for https://student-portal.executrain.co.id
 * Resolution-independent, zero network latency, 100% offline-ready.
 */
function StudentPortalQRCode() {
  return (
    <svg
      viewBox="0 0 29 29"
      className="size-full"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="QR Code to https://student-portal.executrain.co.id"
      shapeRendering="crispEdges"
    >
      <rect width="29" height="29" fill="white" />
      <path
        fill="#1e293b"
        d="M 0,0 l 1,0 0,1 -1,0 z M 1,0 l 1,0 0,1 -1,0 z M 2,0 l 1,0 0,1 -1,0 z M 3,0 l 1,0 0,1 -1,0 z M 4,0 l 1,0 0,1 -1,0 z M 5,0 l 1,0 0,1 -1,0 z M 6,0 l 1,0 0,1 -1,0 z M 9,0 l 1,0 0,1 -1,0 z M 13,0 l 1,0 0,1 -1,0 z M 17,0 l 1,0 0,1 -1,0 z M 18,0 l 1,0 0,1 -1,0 z M 19,0 l 1,0 0,1 -1,0 z M 22,0 l 1,0 0,1 -1,0 z M 23,0 l 1,0 0,1 -1,0 z M 24,0 l 1,0 0,1 -1,0 z M 25,0 l 1,0 0,1 -1,0 z M 26,0 l 1,0 0,1 -1,0 z M 27,0 l 1,0 0,1 -1,0 z M 28,0 l 1,0 0,1 -1,0 z M 0,1 l 1,0 0,1 -1,0 z M 6,1 l 1,0 0,1 -1,0 z M 8,1 l 1,0 0,1 -1,0 z M 9,1 l 1,0 0,1 -1,0 z M 11,1 l 1,0 0,1 -1,0 z M 12,1 l 1,0 0,1 -1,0 z M 13,1 l 1,0 0,1 -1,0 z M 14,1 l 1,0 0,1 -1,0 z M 15,1 l 1,0 0,1 -1,0 z M 16,1 l 1,0 0,1 -1,0 z M 17,1 l 1,0 0,1 -1,0 z M 22,1 l 1,0 0,1 -1,0 z M 28,1 l 1,0 0,1 -1,0 z M 0,2 l 1,0 0,1 -1,0 z M 2,2 l 1,0 0,1 -1,0 z M 3,2 l 1,0 0,1 -1,0 z M 4,2 l 1,0 0,1 -1,0 z M 6,2 l 1,0 0,1 -1,0 z M 9,2 l 1,0 0,1 -1,0 z M 10,2 l 1,0 0,1 -1,0 z M 11,2 l 1,0 0,1 -1,0 z M 16,2 l 1,0 0,1 -1,0 z M 18,2 l 1,0 0,1 -1,0 z M 20,2 l 1,0 0,1 -1,0 z M 22,2 l 1,0 0,1 -1,0 z M 24,2 l 1,0 0,1 -1,0 z M 25,2 l 1,0 0,1 -1,0 z M 26,2 l 1,0 0,1 -1,0 z M 28,2 l 1,0 0,1 -1,0 z M 0,3 l 1,0 0,1 -1,0 z M 2,3 l 1,0 0,1 -1,0 z M 3,3 l 1,0 0,1 -1,0 z M 4,3 l 1,0 0,1 -1,0 z M 6,3 l 1,0 0,1 -1,0 z M 8,3 l 1,0 0,1 -1,0 z M 9,3 l 1,0 0,1 -1,0 z M 11,3 l 1,0 0,1 -1,0 z M 13,3 l 1,0 0,1 -1,0 z M 14,3 l 1,0 0,1 -1,0 z M 17,3 l 1,0 0,1 -1,0 z M 19,3 l 1,0 0,1 -1,0 z M 22,3 l 1,0 0,1 -1,0 z M 24,3 l 1,0 0,1 -1,0 z M 25,3 l 1,0 0,1 -1,0 z M 26,3 l 1,0 0,1 -1,0 z M 28,3 l 1,0 0,1 -1,0 z M 0,4 l 1,0 0,1 -1,0 z M 2,4 l 1,0 0,1 -1,0 z M 3,4 l 1,0 0,1 -1,0 z M 4,4 l 1,0 0,1 -1,0 z M 6,4 l 1,0 0,1 -1,0 z M 10,4 l 1,0 0,1 -1,0 z M 12,4 l 1,0 0,1 -1,0 z M 13,4 l 1,0 0,1 -1,0 z M 16,4 l 1,0 0,1 -1,0 z M 18,4 l 1,0 0,1 -1,0 z M 19,4 l 1,0 0,1 -1,0 z M 20,4 l 1,0 0,1 -1,0 z M 22,4 l 1,0 0,1 -1,0 z M 24,4 l 1,0 0,1 -1,0 z M 25,4 l 1,0 0,1 -1,0 z M 26,4 l 1,0 0,1 -1,0 z M 28,4 l 1,0 0,1 -1,0 z M 0,5 l 1,0 0,1 -1,0 z M 6,5 l 1,0 0,1 -1,0 z M 8,5 l 1,0 0,1 -1,0 z M 10,5 l 1,0 0,1 -1,0 z M 15,5 l 1,0 0,1 -1,0 z M 16,5 l 1,0 0,1 -1,0 z M 20,5 l 1,0 0,1 -1,0 z M 22,5 l 1,0 0,1 -1,0 z M 28,5 l 1,0 0,1 -1,0 z M 0,6 l 1,0 0,1 -1,0 z M 1,6 l 1,0 0,1 -1,0 z M 2,6 l 1,0 0,1 -1,0 z M 3,6 l 1,0 0,1 -1,0 z M 4,6 l 1,0 0,1 -1,0 z M 5,6 l 1,0 0,1 -1,0 z M 6,6 l 1,0 0,1 -1,0 z M 8,6 l 1,0 0,1 -1,0 z M 10,6 l 1,0 0,1 -1,0 z M 12,6 l 1,0 0,1 -1,0 z M 14,6 l 1,0 0,1 -1,0 z M 16,6 l 1,0 0,1 -1,0 z M 18,6 l 1,0 0,1 -1,0 z M 20,6 l 1,0 0,1 -1,0 z M 22,6 l 1,0 0,1 -1,0 z M 23,6 l 1,0 0,1 -1,0 z M 24,6 l 1,0 0,1 -1,0 z M 25,6 l 1,0 0,1 -1,0 z M 26,6 l 1,0 0,1 -1,0 z M 27,6 l 1,0 0,1 -1,0 z M 28,6 l 1,0 0,1 -1,0 z M 12,7 l 1,0 0,1 -1,0 z M 14,7 l 1,0 0,1 -1,0 z M 0,8 l 1,0 0,1 -1,0 z M 1,8 l 1,0 0,1 -1,0 z M 2,8 l 1,0 0,1 -1,0 z M 3,8 l 1,0 0,1 -1,0 z M 4,8 l 1,0 0,1 -1,0 z M 6,8 l 1,0 0,1 -1,0 z M 7,8 l 1,0 0,1 -1,0 z M 8,8 l 1,0 0,1 -1,0 z M 9,8 l 1,0 0,1 -1,0 z M 10,8 l 1,0 0,1 -1,0 z M 12,8 l 1,0 0,1 -1,0 z M 13,8 l 1,0 0,1 -1,0 z M 14,8 l 1,0 0,1 -1,0 z M 15,8 l 1,0 0,1 -1,0 z M 17,8 l 1,0 0,1 -1,0 z M 21,8 l 1,0 0,1 -1,0 z M 23,8 l 1,0 0,1 -1,0 z M 25,8 l 1,0 0,1 -1,0 z M 27,8 l 1,0 0,1 -1,0 z M 0,9 l 1,0 0,1 -1,0 z M 4,9 l 1,0 0,1 -1,0 z M 7,9 l 1,0 0,1 -1,0 z M 8,9 l 1,0 0,1 -1,0 z M 9,9 l 1,0 0,1 -1,0 z M 16,9 l 1,0 0,1 -1,0 z M 17,9 l 1,0 0,1 -1,0 z M 19,9 l 1,0 0,1 -1,0 z M 20,9 l 1,0 0,1 -1,0 z M 21,9 l 1,0 0,1 -1,0 z M 22,9 l 1,0 0,1 -1,0 z M 23,9 l 1,0 0,1 -1,0 z M 24,9 l 1,0 0,1 -1,0 z M 28,9 l 1,0 0,1 -1,0 z M 0,10 l 1,0 0,1 -1,0 z M 1,10 l 1,0 0,1 -1,0 z M 3,10 l 1,0 0,1 -1,0 z M 4,10 l 1,0 0,1 -1,0 z M 6,10 l 1,0 0,1 -1,0 z M 8,10 l 1,0 0,1 -1,0 z M 9,10 l 1,0 0,1 -1,0 z M 11,10 l 1,0 0,1 -1,0 z M 12,10 l 1,0 0,1 -1,0 z M 14,10 l 1,0 0,1 -1,0 z M 15,10 l 1,0 0,1 -1,0 z M 18,10 l 1,0 0,1 -1,0 z M 24,10 l 1,0 0,1 -1,0 z M 4,11 l 1,0 0,1 -1,0 z M 7,11 l 1,0 0,1 -1,0 z M 8,11 l 1,0 0,1 -1,0 z M 9,11 l 1,0 0,1 -1,0 z M 10,11 l 1,0 0,1 -1,0 z M 11,11 l 1,0 0,1 -1,0 z M 16,11 l 1,0 0,1 -1,0 z M 18,11 l 1,0 0,1 -1,0 z M 20,11 l 1,0 0,1 -1,0 z M 23,11 l 1,0 0,1 -1,0 z M 24,11 l 1,0 0,1 -1,0 z M 25,11 l 1,0 0,1 -1,0 z M 27,11 l 1,0 0,1 -1,0 z M 2,12 l 1,0 0,1 -1,0 z M 4,12 l 1,0 0,1 -1,0 z M 6,12 l 1,0 0,1 -1,0 z M 9,12 l 1,0 0,1 -1,0 z M 11,12 l 1,0 0,1 -1,0 z M 17,12 l 1,0 0,1 -1,0 z M 20,12 l 1,0 0,1 -1,0 z M 25,12 l 1,0 0,1 -1,0 z M 26,12 l 1,0 0,1 -1,0 z M 1,13 l 1,0 0,1 -1,0 z M 2,13 l 1,0 0,1 -1,0 z M 5,13 l 1,0 0,1 -1,0 z M 7,13 l 1,0 0,1 -1,0 z M 10,13 l 1,0 0,1 -1,0 z M 11,13 l 1,0 0,1 -1,0 z M 12,13 l 1,0 0,1 -1,0 z M 13,13 l 1,0 0,1 -1,0 z M 17,13 l 1,0 0,1 -1,0 z M 18,13 l 1,0 0,1 -1,0 z M 19,13 l 1,0 0,1 -1,0 z M 20,13 l 1,0 0,1 -1,0 z M 22,13 l 1,0 0,1 -1,0 z M 23,13 l 1,0 0,1 -1,0 z M 24,13 l 1,0 0,1 -1,0 z M 25,13 l 1,0 0,1 -1,0 z M 26,13 l 1,0 0,1 -1,0 z M 0,14 l 1,0 0,1 -1,0 z M 1,14 l 1,0 0,1 -1,0 z M 2,14 l 1,0 0,1 -1,0 z M 3,14 l 1,0 0,1 -1,0 z M 4,14 l 1,0 0,1 -1,0 z M 5,14 l 1,0 0,1 -1,0 z M 6,14 l 1,0 0,1 -1,0 z M 8,14 l 1,0 0,1 -1,0 z M 10,14 l 1,0 0,1 -1,0 z M 14,14 l 1,0 0,1 -1,0 z M 15,14 l 1,0 0,1 -1,0 z M 16,14 l 1,0 0,1 -1,0 z M 17,14 l 1,0 0,1 -1,0 z M 18,14 l 1,0 0,1 -1,0 z M 20,14 l 1,0 0,1 -1,0 z M 23,14 l 1,0 0,1 -1,0 z M 28,14 l 1,0 0,1 -1,0 z M 0,15 l 1,0 0,1 -1,0 z M 3,15 l 1,0 0,1 -1,0 z M 4,15 l 1,0 0,1 -1,0 z M 5,15 l 1,0 0,1 -1,0 z M 7,15 l 1,0 0,1 -1,0 z M 8,15 l 1,0 0,1 -1,0 z M 10,15 l 1,0 0,1 -1,0 z M 12,15 l 1,0 0,1 -1,0 z M 13,15 l 1,0 0,1 -1,0 z M 16,15 l 1,0 0,1 -1,0 z M 19,15 l 1,0 0,1 -1,0 z M 21,15 l 1,0 0,1 -1,0 z M 22,15 l 1,0 0,1 -1,0 z M 23,15 l 1,0 0,1 -1,0 z M 24,15 l 1,0 0,1 -1,0 z M 27,15 l 1,0 0,1 -1,0 z M 1,16 l 1,0 0,1 -1,0 z M 3,16 l 1,0 0,1 -1,0 z M 4,16 l 1,0 0,1 -1,0 z M 5,16 l 1,0 0,1 -1,0 z M 6,16 l 1,0 0,1 -1,0 z M 10,16 l 1,0 0,1 -1,0 z M 12,16 l 1,0 0,1 -1,0 z M 14,16 l 1,0 0,1 -1,0 z M 17,16 l 1,0 0,1 -1,0 z M 20,16 l 1,0 0,1 -1,0 z M 23,16 l 1,0 0,1 -1,0 z M 25,16 l 1,0 0,1 -1,0 z M 26,16 l 1,0 0,1 -1,0 z M 0,17 l 1,0 0,1 -1,0 z M 16,17 l 1,0 0,1 -1,0 z M 18,17 l 1,0 0,1 -1,0 z M 19,17 l 1,0 0,1 -1,0 z M 20,17 l 1,0 0,1 -1,0 z M 22,17 l 1,0 0,1 -1,0 z M 23,17 l 1,0 0,1 -1,0 z M 24,17 l 1,0 0,1 -1,0 z M 26,17 l 1,0 0,1 -1,0 z M 28,17 l 1,0 0,1 -1,0 z M 0,18 l 1,0 0,1 -1,0 z M 4,18 l 1,0 0,1 -1,0 z M 6,18 l 1,0 0,1 -1,0 z M 7,18 l 1,0 0,1 -1,0 z M 8,18 l 1,0 0,1 -1,0 z M 9,18 l 1,0 0,1 -1,0 z M 10,18 l 1,0 0,1 -1,0 z M 11,18 l 1,0 0,1 -1,0 z M 12,18 l 1,0 0,1 -1,0 z M 15,18 l 1,0 0,1 -1,0 z M 16,18 l 1,0 0,1 -1,0 z M 17,18 l 1,0 0,1 -1,0 z M 18,18 l 1,0 0,1 -1,0 z M 20,18 l 1,0 0,1 -1,0 z M 24,18 l 1,0 0,1 -1,0 z M 26,18 l 1,0 0,1 -1,0 z M 0,19 l 1,0 0,1 -1,0 z M 3,19 l 1,0 0,1 -1,0 z M 4,19 l 1,0 0,1 -1,0 z M 8,19 l 1,0 0,1 -1,0 z M 10,19 l 1,0 0,1 -1,0 z M 11,19 l 1,0 0,1 -1,0 z M 14,19 l 1,0 0,1 -1,0 z M 15,19 l 1,0 0,1 -1,0 z M 19,19 l 1,0 0,1 -1,0 z M 20,19 l 1,0 0,1 -1,0 z M 21,19 l 1,0 0,1 -1,0 z M 23,19 l 1,0 0,1 -1,0 z M 24,19 l 1,0 0,1 -1,0 z M 27,19 l 1,0 0,1 -1,0 z M 0,20 l 1,0 0,1 -1,0 z M 3,20 l 1,0 0,1 -1,0 z M 5,20 l 1,0 0,1 -1,0 z M 6,20 l 1,0 0,1 -1,0 z M 8,20 l 1,0 0,1 -1,0 z M 11,20 l 1,0 0,1 -1,0 z M 17,20 l 1,0 0,1 -1,0 z M 19,20 l 1,0 0,1 -1,0 z M 20,20 l 1,0 0,1 -1,0 z M 21,20 l 1,0 0,1 -1,0 z M 22,20 l 1,0 0,1 -1,0 z M 23,20 l 1,0 0,1 -1,0 z M 24,20 l 1,0 0,1 -1,0 z M 26,20 l 1,0 0,1 -1,0 z M 27,20 l 1,0 0,1 -1,0 z M 28,20 l 1,0 0,1 -1,0 z M 8,21 l 1,0 0,1 -1,0 z M 9,21 l 1,0 0,1 -1,0 z M 12,21 l 1,0 0,1 -1,0 z M 13,21 l 1,0 0,1 -1,0 z M 14,21 l 1,0 0,1 -1,0 z M 16,21 l 1,0 0,1 -1,0 z M 20,21 l 1,0 0,1 -1,0 z M 24,21 l 1,0 0,1 -1,0 z M 25,21 l 1,0 0,1 -1,0 z M 26,21 l 1,0 0,1 -1,0 z M 27,21 l 1,0 0,1 -1,0 z M 28,21 l 1,0 0,1 -1,0 z M 0,22 l 1,0 0,1 -1,0 z M 1,22 l 1,0 0,1 -1,0 z M 2,22 l 1,0 0,1 -1,0 z M 3,22 l 1,0 0,1 -1,0 z M 4,22 l 1,0 0,1 -1,0 z M 5,22 l 1,0 0,1 -1,0 z M 6,22 l 1,0 0,1 -1,0 z M 8,22 l 1,0 0,1 -1,0 z M 9,22 l 1,0 0,1 -1,0 z M 10,22 l 1,0 0,1 -1,0 z M 13,22 l 1,0 0,1 -1,0 z M 14,22 l 1,0 0,1 -1,0 z M 15,22 l 1,0 0,1 -1,0 z M 16,22 l 1,0 0,1 -1,0 z M 19,22 l 1,0 0,1 -1,0 z M 20,22 l 1,0 0,1 -1,0 z M 22,22 l 1,0 0,1 -1,0 z M 24,22 l 1,0 0,1 -1,0 z M 25,22 l 1,0 0,1 -1,0 z M 26,22 l 1,0 0,1 -1,0 z M 0,23 l 1,0 0,1 -1,0 z M 6,23 l 1,0 0,1 -1,0 z M 12,23 l 1,0 0,1 -1,0 z M 13,23 l 1,0 0,1 -1,0 z M 15,23 l 1,0 0,1 -1,0 z M 19,23 l 1,0 0,1 -1,0 z M 20,23 l 1,0 0,1 -1,0 z M 24,23 l 1,0 0,1 -1,0 z M 28,23 l 1,0 0,1 -1,0 z M 0,24 l 1,0 0,1 -1,0 z M 2,24 l 1,0 0,1 -1,0 z M 3,24 l 1,0 0,1 -1,0 z M 4,24 l 1,0 0,1 -1,0 z M 6,24 l 1,0 0,1 -1,0 z M 8,24 l 1,0 0,1 -1,0 z M 10,24 l 1,0 0,1 -1,0 z M 12,24 l 1,0 0,1 -1,0 z M 14,24 l 1,0 0,1 -1,0 z M 15,24 l 1,0 0,1 -1,0 z M 17,24 l 1,0 0,1 -1,0 z M 20,24 l 1,0 0,1 -1,0 z M 21,24 l 1,0 0,1 -1,0 z M 22,24 l 1,0 0,1 -1,0 z M 23,24 l 1,0 0,1 -1,0 z M 24,24 l 1,0 0,1 -1,0 z M 26,24 l 1,0 0,1 -1,0 z M 0,25 l 1,0 0,1 -1,0 z M 2,25 l 1,0 0,1 -1,0 z M 3,25 l 1,0 0,1 -1,0 z M 4,25 l 1,0 0,1 -1,0 z M 6,25 l 1,0 0,1 -1,0 z M 8,25 l 1,0 0,1 -1,0 z M 9,25 l 1,0 0,1 -1,0 z M 10,25 l 1,0 0,1 -1,0 z M 16,25 l 1,0 0,1 -1,0 z M 21,25 l 1,0 0,1 -1,0 z M 23,25 l 1,0 0,1 -1,0 z M 25,25 l 1,0 0,1 -1,0 z M 26,25 l 1,0 0,1 -1,0 z M 27,25 l 1,0 0,1 -1,0 z M 28,25 l 1,0 0,1 -1,0 z M 0,26 l 1,0 0,1 -1,0 z M 2,26 l 1,0 0,1 -1,0 z M 3,26 l 1,0 0,1 -1,0 z M 4,26 l 1,0 0,1 -1,0 z M 6,26 l 1,0 0,1 -1,0 z M 8,26 l 1,0 0,1 -1,0 z M 11,26 l 1,0 0,1 -1,0 z M 12,26 l 1,0 0,1 -1,0 z M 15,26 l 1,0 0,1 -1,0 z M 21,26 l 1,0 0,1 -1,0 z M 22,26 l 1,0 0,1 -1,0 z M 23,26 l 1,0 0,1 -1,0 z M 24,26 l 1,0 0,1 -1,0 z M 25,26 l 1,0 0,1 -1,0 z M 26,26 l 1,0 0,1 -1,0 z M 27,26 l 1,0 0,1 -1,0 z M 0,27 l 1,0 0,1 -1,0 z M 6,27 l 1,0 0,1 -1,0 z M 8,27 l 1,0 0,1 -1,0 z M 11,27 l 1,0 0,1 -1,0 z M 14,27 l 1,0 0,1 -1,0 z M 18,27 l 1,0 0,1 -1,0 z M 19,27 l 1,0 0,1 -1,0 z M 20,27 l 1,0 0,1 -1,0 z M 22,27 l 1,0 0,1 -1,0 z M 23,27 l 1,0 0,1 -1,0 z M 25,27 l 1,0 0,1 -1,0 z M 27,27 l 1,0 0,1 -1,0 z M 0,28 l 1,0 0,1 -1,0 z M 1,28 l 1,0 0,1 -1,0 z M 2,28 l 1,0 0,1 -1,0 z M 3,28 l 1,0 0,1 -1,0 z M 4,28 l 1,0 0,1 -1,0 z M 5,28 l 1,0 0,1 -1,0 z M 6,28 l 1,0 0,1 -1,0 z M 8,28 l 1,0 0,1 -1,0 z M 9,28 l 1,0 0,1 -1,0 z M 11,28 l 1,0 0,1 -1,0 z M 15,28 l 1,0 0,1 -1,0 z M 16,28 l 1,0 0,1 -1,0 z M 17,28 l 1,0 0,1 -1,0 z M 19,28 l 1,0 0,1 -1,0 z M 24,28 l 1,0 0,1 -1,0 z M 25,28 l 1,0 0,1 -1,0 z M 26,28 l 1,0 0,1 -1,0 z "
      />
    </svg>
  );
}

export default function PresentCodePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const api = useApi();

  const codeParam = searchParams.get("code");
  const trainingId = searchParams.get("trainingId");

  const [fetchedCode, setFetchedCode] = useState<string>("");

  // Fetch training detail if code was not explicitly provided in URL
  useEffect(() => {
    if (codeParam || !trainingId) return;

    let isCancelled = false;
    api<TrainingDetailResponse>(`/api/v1/internal/trainers/me/trainings/${trainingId}/detail`)
      .then((res) => {
        if (!isCancelled && res?.training?.classCode) {
          setFetchedCode(res.training.classCode);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch training class code for presentation:", err);
      });

    return () => {
      isCancelled = true;
    };
  }, [codeParam, trainingId, api]);

  // Dynamic code from URL param -> fetched from training detail -> fallback
  const rawCode = (codeParam || fetchedCode || "").trim().toUpperCase();
  const classCodeCharacters = rawCode.split("");

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans">
      {/* Simplified Form Variant Navbar */}
      <Navbar
        variant="Form"
        backLabel="Back to Monitor Class"
        onBack={() => {
          router.push(trainingId ? `/trainer/monitor-class?trainingId=${trainingId}` : "/trainer/monitor-class");
        }}
      />

      {/* Main Presentation View */}
      <main className="flex-1 w-full flex justify-center items-center px-4 py-8 md:px-6">
        <div className="w-full max-w-[1438px] flex justify-center items-center">
          <div className="shadow-[0px_4px_40px_0px_rgba(0,0,0,0.05)] flex flex-col md:flex-row justify-start items-stretch rounded-[40px]">
            {/* Left Card: Red Radial with QR Code */}
            <div className="self-stretch px-8 py-10 bg-radial-[at_50%_0%] from-red-400 to-rose-600 rounded-t-[40px] md:rounded-tr-none md:rounded-l-[40px] flex flex-col justify-center items-center gap-4 shrink-0">
              <div className="size-52 p-5 bg-white rounded-3xl outline outline-2 outline-offset-[-2px] outline-gray-200 flex justify-center items-center">
                <StudentPortalQRCode />
              </div>
              <div className="text-center justify-start text-white text-xl font-medium font-sans">
                Point your phone camera <br />
                at the code
              </div>
            </div>

            {/* Right Card: White Information & Class Code Box */}
            <div className="self-stretch flex-1 px-8 py-10 bg-white rounded-b-[40px] md:rounded-bl-none md:rounded-r-[40px] outline outline-1 outline-offset-[-1px] outline-gray-200 flex flex-col justify-center items-start gap-6">
              {/* Title & Subtitle */}
              <div className="flex flex-col justify-start items-start gap-1">
                <div className="justify-start text-gray-600 text-3xl md:text-5xl font-medium font-sans">
                  Class Preparation
                </div>
                <div className="text-left md:text-center justify-start text-zinc-950/60 text-lg md:text-xl font-medium font-sans">
                  Get ready for class by joining using the student portal
                </div>
              </div>

              {/* Portal URL */}
              <div className="flex flex-col justify-start items-start gap-3">
                <div className="text-left md:text-center justify-start text-gray-600 text-lg md:text-xl font-medium font-sans">
                  Scan the QR code or open the portal URL:
                </div>
                <div className="px-6 py-3 bg-blue-500/20 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-blue-500 inline-flex justify-center items-center gap-2.5">
                  <div className="text-center justify-start text-blue-500 text-xl md:text-2xl font-medium font-sans select-all">
                    student-portal.executrain.co.id
                  </div>
                </div>
              </div>

              {/* Dynamic Class Code */}
              <div className="self-stretch flex flex-col justify-start items-start gap-3">
                <div className="text-left md:text-center justify-start text-gray-600 text-lg md:text-xl font-medium font-sans">
                  Your class code:
                </div>
                {classCodeCharacters.length ? (
                  <div className="self-stretch inline-flex flex-wrap justify-start items-start gap-3">
                    {classCodeCharacters.map((char, index) => (
                      <div
                        key={index}
                        className="w-14 p-3 bg-blue-500/20 rounded-xl outline outline-1 outline-offset-[-1px] outline-blue-500 inline-flex flex-col justify-center items-center gap-2.5"
                      >
                        <div className="justify-start text-blue-500 text-2xl font-medium font-sans">
                          {char}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-zinc-500">Class Code is not available for this Training.</p>}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
