package com.genuinemuffinman.mealapp.data.local

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface MealPlanEntryDao {
    @Insert(onConflict = androidx.room.OnConflictStrategy.REPLACE)
    suspend fun insert(entry: MealPlanEntry): Long

    @Update
    suspend fun update(entry: MealPlanEntry)

    @Delete
    suspend fun delete(entry: MealPlanEntry)

    @Query("SELECT * FROM meal_plan_entries WHERE weekId = :weekId")
    fun observeForWeek(weekId: Long): Flow<List<MealPlanEntry>>

    @Query("SELECT * FROM meal_plan_entries WHERE weekId = :weekId AND day = :day")
    fun observeForDay(weekId: Long, day: Int): Flow<List<MealPlanEntry>>

    @Query("DELETE FROM meal_plan_entries WHERE weekId = :weekId")
    suspend fun clearWeek(weekId: Long)

    @Transaction
    @Query("SELECT * FROM meal_plan_entries WHERE weekId = :weekId")
    suspend fun getForWeek(weekId: Long): List<MealPlanEntry>
}
