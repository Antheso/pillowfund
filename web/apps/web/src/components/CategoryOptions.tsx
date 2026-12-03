import type { Category } from '@pillowfund/core';
import { NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select';

/**
 * `<option>`s for a category select: "no category" first (when labelled), then the categories
 * under their group names, groups in the order they first appear.
 */
export function CategoryOptions(props: {
  categories: readonly Category[];
  /** Label of the "no category" option, whose value is `''`; leave out for no such option. */
  noneLabel?: string;
}) {
  return (
    <>
      {props.noneLabel !== undefined && (
        <NativeSelectOption value="">{props.noneLabel}</NativeSelectOption>
      )}
      {groupByName(props.categories).map(([group, members]) => (
        <NativeSelectOptGroup key={group} label={group}>
          {members.map((category) => (
            <NativeSelectOption key={category.id} value={category.id}>
              {category.name}
            </NativeSelectOption>
          ))}
        </NativeSelectOptGroup>
      ))}
    </>
  );
}

function groupByName(categories: readonly Category[]): [string, Category[]][] {
  const groups = new Map<string, Category[]>();
  for (const category of categories) {
    const members = groups.get(category.group);
    if (members) members.push(category);
    else groups.set(category.group, [category]);
  }
  return [...groups];
}
