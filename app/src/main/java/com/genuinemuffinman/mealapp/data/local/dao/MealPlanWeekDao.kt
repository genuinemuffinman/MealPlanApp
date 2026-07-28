package com.genuinemuffinman.mealapp.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.Query
import androidx.room.Update
import androidx.room.Delete
import kotlinx.coroutines.flow.Flow

@Dao
interface MealPlanWeekDao {
    @Insert(onConflict = androidx.room.OnConflictStrategy.REPLACE)
    suspend fun insert(week: MealPlanWeek): Long

    @Query("SELECT * FROM meal_plan_weeks ORDER BY startDate DESC")
    fun observeAll(): Flow<List<MealPlanWeek>>

    @Query("SELECT * FROM meal_plan_weeks WHERE id = :id")
    suspend fun getById(id: Long): MealPlanWeek?

    @Query("SELECT * FROM meal_plan_weeks WHERE startDate = :start AND householdId = :hid")
    suspend fun getByStartDate(start: Long, hid: String = "default"): MealPlanWeek?
}
