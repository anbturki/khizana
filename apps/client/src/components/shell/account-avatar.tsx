import { Avatar, AvatarFallback, AvatarImage } from "@anbase/components";
import type { ComponentProps } from "react";
import { initials } from "@/lib/initials";

type AvatarSize = NonNullable<ComponentProps<typeof Avatar>["size"]>;

export interface AccountAvatarProps {
  readonly name: string;
  readonly image: string;
  readonly size?: AvatarSize;
}

export function AccountAvatar({ name, image, size = "lg" }: AccountAvatarProps) {
  return (
    <Avatar size={size}>
      {image === "" ? null : <AvatarImage alt="" src={image} />}
      <AvatarFallback className="bg-avatar font-bold text-avatar-foreground text-sm">
        {initials(name, 2)}
      </AvatarFallback>
    </Avatar>
  );
}
