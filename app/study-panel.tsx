import type { ComponentProps } from "react";
import type { Planner } from "../lib/freethink/model";
import { recordSkill } from "../lib/freethink/tutor";
import { Guide } from "./guide";
import { SamplePractice } from "./practice";
import { SampleStudy } from "./tutor";

// Keep both the sample and real study tools in one on-demand chunk.
type GuideProps = Omit<ComponentProps<typeof Guide>, "saveSkill"> & {
  plan: Planner;
  save: (plan: Planner) => Promise<boolean>;
};
type Props = GuideProps | { sample: true; add: () => void };
export default function StudyPanel(props: Props) {
  if (!("sample" in props)) {
    const { plan, save, ...guide } = props;
    return <Guide {...guide}
      saveSkill={(source, skill) => save(recordSkill(plan, guide.course.id, source, skill))} />;
  }
  return (
    <SampleStudy add={props.add} practice={(material) => (
      <SamplePractice key={material.id} material={material} add={props.add} />
    )} />
  );
}
