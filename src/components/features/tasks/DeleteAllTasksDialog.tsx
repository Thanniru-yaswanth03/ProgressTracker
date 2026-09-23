"use client";

import * as React from "react";
import { DeleteConfirmDialog } from "@/components/ui/DeleteConfirmDialog";
import { deleteAllTasksAction } from "@/server/actions/task.actions";
import { useToast } from "@/components/providers/ToastProvider";

export interface DeleteAllTasksDialogProps {
  isOpen: boolean;
  onClose: () => void;
  sectionId?: string | null;
  sectionName?: string | null;
  taskCount: number;
  onSuccess?: (deletedCount: number) => void;
}

export function DeleteAllTasksDialog({
  isOpen,
  onClose,
  sectionId,
  sectionName,
  taskCount,
  onSuccess,
}: DeleteAllTasksDialogProps) {
  const toast = useToast();
  const [isLoading, setIsLoading] = React.useState(false);

  const handleDelete = async () => {
    setIsLoading(true);

    try {
      const res = await deleteAllTasksAction(sectionId);
      if (!res.success) {
        toast.error("Failed to delete tasks", res.error || "Please try again.");
        setIsLoading(false);
        return;
      }

      const count = res.data?.deletedCount ?? taskCount;
      toast.success(
        "All tasks deleted",
        sectionName
          ? `Successfully removed ${count} tasks in "${sectionName}".`
          : `Successfully removed ${count} tasks.`
      );
      setIsLoading(false);
      onClose();
      if (onSuccess) onSuccess(count);
    } catch (err) {
      console.error("DeleteAllTasksDialog error:", err);
      toast.error("Failed to delete tasks", "An unexpected error occurred.");
      setIsLoading(false);
    }
  };

  const itemDescription = sectionName
    ? `all ${taskCount} tasks in "${sectionName}"`
    : `all ${taskCount} tasks`;

  return (
    <DeleteConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={handleDelete}
      title="Delete All Tasks"
      itemName={itemDescription}
      itemType="Tasks"
      warningText="This action will permanently remove all tasks and their associated completed activity entries. This cannot be undone."
      confirmButtonText="Delete All Tasks"
      isLoading={isLoading}
    />
  );
}
