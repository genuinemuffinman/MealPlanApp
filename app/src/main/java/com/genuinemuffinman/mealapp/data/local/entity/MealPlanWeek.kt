package com.genuinemuffinman.mealapp.data.local.entity

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "meal_plan_weeks",
    indices = [Index(value = ["householdId", "startDate"], unique = true)]
)
data class MealPlanWeek(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val householdId: String = "default",
    val startDate: Long  // epoch day start
)
