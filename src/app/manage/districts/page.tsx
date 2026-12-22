"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import { DISTRICT_LABEL, DISTRICT_LABEL_PLURAL, SHOW_DISTRICT_NUMBERS } from "@/lib/wahlkreis-label";
import PageHeader from "@/components/PageHeader";
import { readJson, type AdminDistrict } from "@/lib/api";

type District = AdminDistrict;

export default function DistrictsPage() {
  const [districts, setDistricts] = useState<District[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/districts")
      .then((r) => readJson<District[]>(r))
      .then((data) => {
        setDistricts(data);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return <div className="text-gray-500">Lade {DISTRICT_LABEL_PLURAL}...</div>;
  }

  return (
    <div>
      <PageHeader title={DISTRICT_LABEL_PLURAL} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {districts.map((dist) => (
          <div
            key={dist.id}
            className="bg-white rounded-card border-ui border-line p-4 shadow-ui"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-headline font-bold text-primary text-lg case-ui tracking-ui">
                  {DISTRICT_LABEL} {SHOW_DISTRICT_NUMBERS ? dist.number : dist.name}
                </h3>
                {SHOW_DISTRICT_NUMBERS && <p className="text-sm text-gray-700 mt-1">{dist.name}</p>}
              </div>
              <Link href={`/manage/districts/${dist.id}`}>
                <Button variant="outline" size="sm">Bearbeiten</Button>
              </Link>
            </div>
            <div className="flex gap-4 mt-3 text-sm text-gray-700 border-t-ui border-line pt-3">
              <span>👥 {dist._count.teams} Teams</span>
              <span>📋 {dist._count.actions} Aktionen</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
